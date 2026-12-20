// Real browser actions on two loopback tabs. The second tab never needs an
// OpenClick content script and must receive zero synthetic or physical clicks.
import assert from 'node:assert/strict';
import { launch, screenshot, key, x, until, delay } from './driver.mjs';
import {
  bindings,
  choose,
  hud,
  waitClicks,
  stopped,
  popup,
  press,
  dismiss,
  panel,
  selectItem,
  setField,
} from './native.mjs';

const d = await launch(process.argv[2]);
const keys = bindings(d);
const count = () => d.page('lab.state.times.length');
const reset = () => d.page('lab.reset(),null');
const capture = (name) => screenshot(d.family + '-across-' + name);
const otherEmpty = async (second) => {
  const values = await d.evaluate(
    second,
    '[lab.state.a,lab.state.b,lab.state.trusted,lab.state.hidden,document.documentElement.lastElementChild.localName]',
  );
  assert.deepEqual(values, [0, 0, 0, 0, 'body']);
};
async function switchAway() {
  const second = await d.create(d.url + '?other', false);
  await d.focus(second);
  x('windowfocus', d.windowId);
  await until(() => d.page('document.hidden'), 'original hidden');
  await until(() => d.evaluate(second, '!!window.lab && !document.hidden'), 'second visible');
  await otherEmpty(second);
  return second;
}
async function back(second) {
  await otherEmpty(second);
  await d.drop(second);
  await d.focusMain();
  await until(() => d.page('!document.hidden'), 'original visible');
}
async function stable(ms = 1300) {
  const n = await count();
  await delay(ms);
  assert.equal(await count(), n, 'unexpected later click');
  return n;
}
async function begin({ cancel = false, limited = false } = {}) {
  await reset();
  await popup(d);
  if (limited) {
    await selectItem(d, 279, 320, 1);
    await setField(d, 258, 330, 16);
  }
  panel(d, limited ? 'across-limited' : 'across-idle');
  await press(d, 284, 451, 300);
  capture('confirm');
  // The dialog puts Cancel first. Approval requires choosing the second action.
  if (!cancel) key('Tab');
  key('Return');
  await delay(280);
  if (cancel) {
    await dismiss(d);
    assert.equal(await stable(400), 0);
    return;
  }
  await waitClicks(d, 2);
  assert(await hud(d));
  capture('running');
  await dismiss(d);
}
async function hiddenSample(ms) {
  const [start, t0] = await d.page('[lab.state.hidden,performance.now()]');
  await delay(ms);
  const state = await d.page(
    '({a:lab.state.a,b:lab.state.b,hidden:lab.state.hidden,times:lab.state.times.slice(-lab.state.hidden)})',
  );
  assert.equal(state.b, 0);
  assert(state.hidden >= start + 2, 'no new background actions');
  assert.equal(await d.page('lab.state.order.every(id => id === "a")'), true);
  const times = state.times.slice(start);
  const rate = ((times.length - 1) * 1000) / (times.at(-1) - times[0]);
  if (ms >= 60000) {
    // Read the entire series only at the end so polling cannot keep a
    // document active or wake the extension during a long hidden run.
    const minutes = Array.from(
      { length: Math.floor(ms / 60000) },
      (_, index) => times.filter((t) => Math.floor((t - t0) / 60000) === index).length,
    );
    console.log('Actions by minute:', minutes.join(', '));
    assert(
      minutes.every((n) => n > 0),
      'a full minute without a background action',
    );
  }
  console.log(
    '✓',
    ms / 1000,
    's hidden,',
    times.length,
    'actions on A,',
    rate.toFixed(3),
    'CPS between first and last, zero on B',
  );
}
async function remoteStop() {
  await begin({ cancel: true });
  console.log('✓ cancelled confirmation, zero actions');
  await begin();
  const second = await switchAway();
  key(keys.toggle);
  await delay(350);
  await otherEmpty(second);
  await hiddenSample(5100);
  await popup(d);
  panel(d, 'across-remote', d.anchor.height || 290);
  capture('remote');
  await press(d, 195, 239);
  const n = await stopped(d);
  assert.equal(await stable(), n);
  capture('finished');
  key('Escape');
  await delay(200);
  await back(second);
  assert.equal(await stable(400), n);
  console.log(
    '✓ Stop from the other popup, no injection or events in the new tab, count stable at',
    n,
  );
}
async function longRun() {
  await begin();
  const second = await switchAway();
  const ms = process.argv[4] === 'soak' ? 360000 : 42000;
  await hiddenSample(ms);
  if (!d.ff) {
    const targets = (await d.dev.send('Target.getTargets')).targetInfos;
    assert(
      !targets.some(
        (t) =>
          t.type === 'service_worker' &&
          t.url.startsWith('chrome-extension://' + d.extensionId + '/'),
      ),
    );
    console.log('✓ Chromium worker unloaded');
  }
  key(keys.stop);
  const n = await stopped(d);
  assert.equal(await stable(), n);
  await back(second);
  assert.equal(await stable(400), n);
  console.log('✓ Stop shortcut from a separate tab after', ms / 1000, 's, count stable at', n);
}
async function changeTarget() {
  await begin();
  const second = await switchAway();
  await until(() => d.page('lab.state.hidden>0'), 'first background click');
  await d.page('document.getElementById("change").click(),null');
  const n = await stable(2400);
  await back(second);
  await stable(450);
  key('Escape');
  await stopped(d);
  console.log('✓ replacement beneath fixed point received no further events, stable at', n);
}
async function normal() {
  await reset();
  key(keys.toggle);
  await waitClicks(d, 2);
  const second = await switchAway();
  const n = await stable();
  await back(second);
  assert.equal(await stable(400), n);
  assert.equal(await d.page('lab.state.hidden'), 0);
  key(keys.toggle);
  await waitClicks(d, n + 2);
  key('Escape');
  await stopped(d);
  console.log('✓ next ordinary start still pauses and requires explicit resume');
}
async function resumeAndReturn() {
  await begin();
  const second = await switchAway();
  await until(() => d.page('lab.state.hidden>=2'), 'first two hidden clicks');
  await back(second);
  await waitClicks(d, (await count()) + 3);
  key(keys.toggle);
  await delay(300);
  const paused = await switchAway();
  const n = await stable(1400);
  await back(paused);
  assert.equal(await stable(400), n);
  key(keys.toggle);
  await waitClicks(d, n + 2);
  const again = await switchAway();
  const previous = await count();
  await waitClicks(d, previous + 2, 5500);
  await back(again);
  key('Escape');
  await stopped(d);
  console.log('✓ foreground return, manual pause across tabs, explicit resume and a second switch');
}
async function reloadSource() {
  await begin();
  const second = await switchAway();
  await until(() => d.page('lab.state.hidden>0'), 'first hidden action');
  await d.navigate(d.main, d.url + '?fresh');
  await until(() => d.page('!!window.lab'), 'new document');
  assert.equal(await stable(1400), 0);
  assert.equal(await hud(d), false);
  await back(second);
  assert.equal(await stable(450), 0);
  await d.authorize();
  console.log('✓ original tab navigated while hidden, new document idle');
}
async function limited() {
  await begin({ limited: true });
  const second = await switchAway();
  await waitClicks(d, 16, 22000);
  assert.equal(await stopped(d), 16);
  assert(await d.page('lab.state.hidden>0'));
  assert.equal(await d.page('lab.state.a'), 16);
  await back(second);
  assert.equal(await stable(550), 16);
  console.log('✓ exactly 16 actions including background clicks, no restart');
}
try {
  console.log(d.family, d.version, '· fixed point · 10 requested CPS');
  await d.authorize();
  await choose(d);
  const checks = {
    remoteStop,
    longRun,
    resumeAndReturn,
    changeTarget,
    reloadSource,
    normal,
    limited,
  };
  for (const name of process.argv[3]?.split(',') ?? Object.keys(checks)) await checks[name]();
} catch (error) {
  capture('failure');
  throw error;
} finally {
  await d.close();
}
