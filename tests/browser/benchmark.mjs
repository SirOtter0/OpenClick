import { strict as assert } from 'node:assert';
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import os from 'node:os';
import { launch, screenshot, key, delay, until } from './driver.mjs';
import {
  bindings,
  choose,
  popup,
  rate,
  waitClicks,
  stopped,
  dismiss,
  selectItem,
} from './native.mjs';
import { measure, distribution } from './metrics.mjs';

const [, , family, mode = 'matrix'] = process.argv;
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
  if (tag === 'popup') await popup(d);
  const end = measure(d.pid);
  await delay(duration);
  const resources = end();
  if (tag === 'popup') await dismiss(d);
  key('Escape');
  await stopped(d);
  const sample = await d.page(
    '(({times,esc,teardown,a,b,aux,double,hidden})=>({times,esc,teardown,a,b,aux,double,hidden}))(lab.state)',
  );
  const { times, esc, teardown, ...rest } = sample;
  assert(esc !== null && teardown !== null, 'ESC was delivered');
  assert(times.at(-1) <= esc, 'no events after Escape');
  assert.equal(rest.hidden, 0);
  const observed = tag === 'double' ? times.filter((_, index) => !(index % 2)) : times;
  const actual = (1000 * (observed.length - 1)) / (observed.at(-1) - observed[0]);
  if (tag === 'visible' && cps <= 50)
    assert(Math.abs(actual / cps - 1) < 0.25, 'configured speed did not match');
  store(tag, cps, rep, observed, resources, { ...rest, teardownMs: +(teardown - esc).toFixed(3) });
}
async function matrix() {
  await d.authorize();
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
  meta.hidden = { before, after, restored, duration: 4000 };
  key(keys.stop);
  await stopped(d);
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
  else await matrix();
} catch (error) {
  screenshot(family + '-bench-failure');
  throw error;
} finally {
  writeFileSync(file + '.json', JSON.stringify({ meta, results }, null, 2) + '\n');
  writeFileSync(file + '.times.json.gz', gzipSync(JSON.stringify(raw), { level: 9 }));
  await d.close();
}
