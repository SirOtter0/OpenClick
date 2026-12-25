import assert from 'node:assert/strict';
import { launch, screenshot, key, x, delay, until } from './driver.mjs';
import {
  bindings,
  center,
  choose,
  mouse,
  popup,
  press,
  addElement,
  clickStep,
  hud,
  waitClicks,
  stopped,
  dismiss,
  selectItem,
  setField,
  panel,
  toolbar,
} from './native.mjs';

const d = await launch(process.argv[2]);
const keys = bindings(d);
const only = process.argv[3];
const received = () => d.page('lab.state.times.length');
const reset = () => d.page('lab.reset()');
const order = () => d.page("lab.state.order.join('')");
async function steady(duration = 320) {
  const before = await received();
  await delay(duration);
  assert.equal(await received(), before, 'page should have no new clicks');
  return before;
}
async function basic() {
  const [x0, y0] = await center(d, 'a');
  x('mousemove', x0, y0);
  key(keys.toggle);
  await waitClicks(d, 2);
  x('mousemove', ...(await center(d, 'b')));
  await until(() => d.page('lab.state.b>1'), 'moving cursor');
  key('Escape');
  await stopped(d);
  assert((await order()).startsWith('aa'));
  console.log('✓ follow cursor, emergency Escape');
  // Travel from the panel over B, the last place of the pointer, and rest on A.
  await reset();
  await popup(d);
  await press(d, 142, 454, 0);
  const [bx, by] = await center(d, 'b');
  for (let step = -4; step < 5; step++) {
    x('mousemove', bx + step * 8, by);
    await delay(80);
  }
  x('mousemove', x0, y0);
  await waitClicks(d, 2);
  assert.equal(await d.page('lab.state.b'), 0);
  await dismiss(d);
  key('Escape');
  await stopped(d);
  console.log('✓ nothing clicked on the way from the panel to the target');
  await reset();
  await choose(d);
  await popup(d);
  await selectItem(d, 279, 320, 1);
  await setField(d, 258, 330, 7);
  await press(d, 113, 450);
  panel(d, 'running-count');
  await waitClicks(d, 7);
  assert.equal(await stopped(d), 7);
  await dismiss(d);
  await reset();
  await popup(d);
  await selectItem(d, 269, 282, 2);
  await setField(d, 257, 330, 480);
  await dismiss(d);
  key(keys.toggle);
  await waitClicks(d);
  const n = await stopped(d);
  assert(n >= 3 && n <= 5, '480ms run at 10 CPS, received ' + n);
  console.log('✓ exactly 7 actions, followed by duration limit');
  await reset();
  await popup(d);
  await selectItem(d, 269, 282, 0);
  await press(d, 142, 454);
  await waitClicks(d, 2);
  const first = await received();
  mouse(66, 320);
  await until(() => d.page('document.hasFocus()'), 'popup closed');
  await waitClicks(d, first + 3);
  key(keys.toggle);
  await delay(240);
  const count = await steady();
  await popup(d);
  panel(d, 'paused');
  await press(d, 114, 453);
  await waitClicks(d, count + 3);
  await press(d, 334, 451);
  await stopped(d);
  await dismiss(d);
  console.log('✓ infinite, popup closed, shortcut pause, popup resume and stop');
}
async function sequences() {
  await reset();
  await addElement(d);
  key(keys.toggle);
  await waitClicks(d, 6);
  key('Escape');
  await stopped(d);
  assert.equal((await order()).slice(0, 6), 'ababab');
  console.log('✓ multi-target fixed point + HTML element');
  await reset();
  await popup(d);
  await press(d, 198, 79);
  await clickStep(d, 0, 2);
  await press(d, 269, 178);
  key('ctrl+a');
  x('type', '230');
  key('Return');
  await delay(220);
  await clickStep(d, 1);
  await selectItem(d, 89, 130, 1);
  panel(d, 'edited-sequence');
  await dismiss(d);
  key(keys.toggle);
  await waitClicks(d, 6);
  assert.equal(await stopped(d), 6);
  assert.equal(await order(), 'aabaab');
  const times = await d.page('lab.state.times');
  assert(times[2] - times[1] >= 220 && times[5] - times[4] >= 220);
  console.log('✓ click repeat, wait, target choice, 2 complete loops in order');
  await reset();
  await d.page(
    "document.getElementById('b').replaceWith(document.getElementById('b').cloneNode(true))",
  );
  key(keys.toggle);
  await waitClicks(d, 2);
  await delay(420);
  assert.equal(await steady(), 2);
  assert.equal(await order(), 'aa');
  key(keys.stop);
  await stopped(d);
  console.log('✓ replacement refused');
}
async function record() {
  await reset();
  await popup(d);
  await press(d, 312, 80);
  await press(d, 177, 349);
  await until(() => hud(d), 'recording');
  mouse(...(await center(d)));
  key('Escape');
  await stopped(d);
  await reset();
  await popup(d);
  await press(d, 175, 349);
  await until(() => hud(d), 'second recording');
  await d.page('document.querySelector("details").open=true');
  const form = await center(d, 'private');
  mouse(...form);
  assert.equal(await d.page('lab.state.formTrusted'), 1, 'form fixture actually clicked');
  mouse(...(await center(d)));
  await delay(180);
  mouse(...(await center(d, 'b')));
  assert.equal(await d.page('lab.state.trusted'), 2);
  screenshot(d.family + '-recording');
  await toolbar(d, 42);
  await stopped(d);
  await d.page('document.querySelector("details").open=false');
  await popup(d);
  panel(d, 'recorded');
  await dismiss(d);
  await reset();
  key(keys.toggle);
  await waitClicks(d, 2);
  assert.equal(await stopped(d), 2);
  assert.equal(await order(), 'ab');
  const times = await d.page('lab.state.times');
  assert(times[1] - times[0] >= 160);
  assert.equal(await d.page('lab.state.formSynthetic'), 0, 'no form replay');
  console.log(
    '✓ cancel, trusted recording, form exclusion, save, ordered replay with measured gap',
  );
  await reset();
  await popup(d);
  await press(d, 90, 284);
  panel(d, 'macro-edit');
  await setField(d, 102, 360, 2);
  key('Return');
  await delay(240);
  panel(d, 'macro-edited');
  await dismiss(d);
  key(keys.toggle);
  await waitClicks(d, 3);
  assert.equal(await stopped(d), 3);
  assert.equal(await order(), 'aab');
  console.log('✓ edited recorded step replayed twice');
  await d.navigate(d.main, d.url + '?restored');
  await d.focusMain();
  await d.authorize();
  key(keys.toggle);
  await until(() => hud(d), 'saved target review');
  assert.equal(await steady(), 0);
  screenshot(d.family + '-review-targets');
  await toolbar(d, 122);
  assert.equal(await stopped(d), 0);
  assert.equal(await steady(), 0);
  key(keys.toggle);
  await waitClicks(d, 3);
  assert.equal(await stopped(d), 3);
  assert.equal(await order(), 'aab');
  console.log('✓ new document requires confirmation and independent start');
}
try {
  console.log(d.version);
  await popup(d);
  await dismiss(d);
  if (!only || only === 'basic') await basic();
  else if (only !== 'record') await choose(d);
  if (!only || only === 'sequence') await sequences();
  if (!only || only === 'record') await record();
} catch (error) {
  screenshot(d.family + '-e2e-failure');
  throw error;
} finally {
  await d.close();
}
