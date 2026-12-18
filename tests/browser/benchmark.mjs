import { strict as assert } from 'node:assert';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import os from 'node:os';
import path from 'node:path';
import { upload } from './transfers.mjs';
import { launch, screenshot, key, delay, until } from './driver.mjs';
import {
  bindings,
  choose,
  addElement,
  popup,
  rate,
  waitClicks,
  stopped,
  dismiss,
  selectItem,
} from './native.mjs';
import { measure, distribution } from './metrics.mjs';

const [, , family, mode = 'matrix'] = process.argv;
assert(
  ['pilot', 'matrix', 'soak', 'scenarios', 'timers', 'tracks'].includes(mode),
  'benchmark mode',
);
const pilot = mode === 'pilot';
const d = await launch(family);
const keys = bindings(d);
const folder = 'artifacts/bench';
mkdirSync(folder, { recursive: true });
const file = folder + '/' + family + '-' + mode;
const raw = [];
const meta = {
  family,
  version: d.version,
  date: new Date().toISOString(),
  commit: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
  build: readFileSync('dist/SHA256SUMS', 'utf8')
    .trim()
    .split('\n')
    .find((line) => line.includes(d.ff ? 'firefox' : 'chromium'))
    .split(' ')[0],
  os: os.type() + ' ' + os.release() + ' ' + os.arch(),
  release: JSON.parse(readFileSync('package.json', 'utf8')).version,
  node: process.version,
  cpu: os.cpus()[0].model,
  logical: os.cpus().length,
  cpuMax: readFileSync('/sys/fs/cgroup/cpu.max', 'utf8').trim(),
  memoryMax: readFileSync('/sys/fs/cgroup/memory.max', 'utf8').trim(),
  viewport: await d.page('[innerWidth,innerHeight,devicePixelRatio]'),
  postTask: await d.page('!!globalThis.scheduler?.postTask'),
};
const results = [];
function store(tag, requested, repeat, times, resources, details = {}) {
  const row = {
    tag,
    requested,
    repeat,
    ...distribution(times, requested),
    ...resources,
    ...details,
  };
  results.push(row);
  raw.push({ tag, requested, repeat, times: times.map((t) => Math.round((t - times[0]) * 1000)) });
  writeFileSync(file + '.json', JSON.stringify({ meta, results }, null, 2) + '\n');
  console.log(
    tag,
    requested,
    repeat,
    row.cps,
    'cps',
    row.cpuPercent,
    '% cpu',
    row.peakRssMiB,
    'MiB',
    row.teardownMs ?? '',
  );
}
async function primitive() {
  for (let rep = 1; rep <= 3; rep++) {
    for (const requested of [100, 250, 500, 1000]) {
      for (const strategy of ['timeout', 'interval', 'task']) {
        const stop = measure(d.pid);
        const times = await d.page(
          'lab.compare(' + JSON.stringify(strategy) + ',' + 1000 / requested + ',2200)',
        );
        const res = stop();
        if (times) store(strategy, requested, rep, times, res);
      }
    }
  }
}
async function trial(tag, cps, rep, duration) {
  await d.page('window.lab.reset()');
  key(keys.toggle);
  await waitClicks(d);
  if (tag === 'popup') {
    await popup(d);
    // Keep popup opening and closing out of the measured interval.
    await d.page('lab.reset()');
  }
  const end = measure(d.pid);
  await delay(duration);
  const resources = end();
  const boundary = tag === 'popup' ? await d.page('lab.state.times.length') : undefined;
  if (tag === 'popup') await dismiss(d);
  key('Escape');
  await stopped(d);
  const sample = await d.page(
    '(({times,esc,teardown,a,b,aux,right,double,hidden})=>({times,esc,teardown,a,b,aux,right,double,hidden}))(lab.state)',
  );
  const { times, esc, teardown, ...rest } = sample;
  assert(esc !== null && teardown !== null, 'ESC was delivered');
  assert(times.at(-1) <= esc, 'no events after Escape');
  assert.equal(rest.hidden, 0);
  const windowed = times.slice(0, boundary);
  assert(windowed.length >= 2 && windowed.length < 500000, 'complete, non-truncated sample');
  const observed = tag === 'double' ? windowed.filter((_, index) => !(index % 2)) : windowed;
  if (tag === 'right' || tag === 'middle') {
    assert.equal(rest.aux, observed.length);
    assert.equal(rest.right, tag === 'right' ? rest.aux : 0);
  }
  if (tag === 'double') assert.equal(rest.double, observed.length);
  if (tag === 'multi' || tag === 'track') {
    const order = await d.page('lab.state.order');
    assert(
      order.every((id, i) => id === (i % 2 ? 'b' : 'a')),
      'alternating order',
    );
    assert(Math.abs(rest.a - rest.b) <= 1);
    if (tag === 'track') assert(observed.length >= 2000, 'at least one full long cycle');
  }
  const actual = (1000 * (observed.length - 1)) / (observed.at(-1) - observed[0]);
  if (tag === 'visible' && cps <= 50)
    assert(Math.abs(actual / cps - 1) < 0.25, 'configured speed did not match');
  store(tag, cps, rep, observed, resources, {
    ...rest,
    duration,
    teardownMs: +(teardown - esc).toFixed(3),
  });
}
async function matrix() {
  await d.authorize();
  if (!pilot) {
    meta.idle = [];
    for (let n = 0; n < 3; n++) {
      const idle = measure(d.pid);
      await delay(4000);
      meta.idle.push(idle());
      assert.equal(await d.page('lab.state.times.length'), 0);
    }
  }
  await choose(d);
  for (const cps of [1, 10, 50, 100, 250, 500, 1000]) {
    await rate(d, cps);
    for (let i = 1; i <= (pilot ? 1 : 5); i++) {
      await trial('visible', cps, i, pilot ? (cps === 1 ? 2300 : 1500) : cps === 1 ? 10100 : 5050);
    }
  }
}
async function stress() {
  await d.authorize();
  await choose(d);
  await rate(d, 100);
  for (const tag of ['popup', 'dynamic', 'load']) {
    if (tag !== 'popup') await d.page('document.querySelector("#' + tag + '").checked=true');
    for (let i = 1; i <= 3; i++) await trial(tag, 100, i, 4000);
    if (tag !== 'popup') await d.page('document.querySelector("#' + tag + '").checked=false');
  }
  for (const [index, tag] of ['right', 'middle', 'double'].entries()) {
    await popup(d);
    await selectItem(d, 105, 322, index + 1);
    await dismiss(d);
    for (let i = 1; i <= 3; i++) await trial(tag, 100, i, 4000);
    const last = results.at(-1);
    assert(tag === 'double' ? last.double > 0 : last.aux > 0);
  }
  await popup(d);
  await selectItem(d, 105, 322, 0);
  await dismiss(d);
  meta.hidden = [];
  for (let n = 0; n < 3; n++) {
    await d.page('lab.reset()');
    key(keys.toggle);
    await waitClicks(d, 10);
    const second = await d.create(d.url + '?background', false);
    await until(() => d.page('document.hidden'), 'tab hidden');
    const before = await d.page('lab.state.times.length');
    await delay(4000);
    const after = await d.page('lab.state.times.length');
    await d.drop(second);
    await d.focusMain();
    await delay(1000);
    const restored = await d.page('lab.state.times.length');
    assert.equal(before, after);
    assert.equal(before, restored);
    assert.equal(await d.page('lab.state.hidden'), 0);
    meta.hidden.push({ before, after, restored, duration: 4000 });
    key(keys.stop);
    await stopped(d);
  }
  await tracks();
}
async function tracks() {
  await d.page('lab.reset()');
  await addElement(d);
  for (let i = 1; i <= 3; i++) await trial('multi', 100, i, 4000);
  const points = await d.page(`['a','b'].map(id=>{
    const r=document.getElementById(id).getBoundingClientRect();
    return {kind:'point',x:Math.round(r.left+r.width/2+scrollX),y:Math.round(r.top+r.height/2+scrollY)};
  })`);
  const targets = points.map((spec, i) => ({
    spec,
    id: (i ? 'b' : 'a').repeat(24),
    button: null,
    intervalMs: null,
  }));
  const steps = Array.from({ length: 2000 }, (_, i) => ({
    kind: 'click',
    targetId: targets[i % 2].id,
    repeat: 1,
    button: null,
    intervalMs: null,
  }));
  const fixture = {
    format: 'OpenClick',
    schema: 1,
    profile: {
      id: '9'.repeat(24),
      name: 'Long sequence',
      mode: 'sequence',
      intervalMs: 5,
      unit: 'cps',
      button: 'left',
      limit: { kind: 'infinite' },
      delayMs: 0,
      pick: 'point',
      markers: true,
      targets,
      sequence: { steps, loops: 0 },
      macros: [],
      macroId: null,
    },
  };
  const source = path.join(d.downloads, 'long.json');
  writeFileSync(source, JSON.stringify(fixture));
  await upload(d, source, 1);
  // Inspectable count check prevents a failed import from becoming a timing result.
  for (let i = 1; i <= 3; i++) await trial('track', 200, i, 14500);
}
async function soak() {
  await d.authorize();
  await choose(d);
  await rate(d, 250);
  await trial('soak', 250, 1, 300000);
}
console.log(meta);
try {
  if (mode === 'timers') await primitive();
  else if (mode === 'scenarios') await stress();
  else if (mode === 'soak') await soak();
  else if (mode === 'tracks') {
    await d.authorize();
    await choose(d);
    await rate(d, 100);
    await tracks();
  } else await matrix();
} catch (error) {
  screenshot(family + '-bench-failure');
  throw error;
} finally {
  writeFileSync(file + '.json', JSON.stringify({ meta, results }, null, 2) + '\n');
  writeFileSync(file + '.times.json.gz', gzipSync(JSON.stringify(raw), { level: 9 }));
  await d.close();
}
