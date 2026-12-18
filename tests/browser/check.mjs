import assert from 'node:assert/strict';
import { launch, screenshot, key, delay, until } from './driver.mjs';
import { bindings, choose, popup, rate, waitClicks, stopped, dismiss } from './native.mjs';
const d = await launch(process.argv[2]);
const keys = bindings(d);
try {
  await popup(d);
  console.log(d.version, d.anchor);
  screenshot(d.family + '-initial');
  await dismiss(d);
  if (!d.ff) {
    const ctx = await d.create(d.popup);
    const cmds = await d.evaluate(ctx, 'chrome.commands.getAll()');
    assert(cmds.length === 4 && cmds.every((c) => c.shortcut));
    await d.drop(ctx);
    await d.focusMain();
  }
  await choose(d);
  screenshot(d.family + '-selected');
  for (const cps of [10, 100, 1000]) {
    await rate(d, cps);
    await d.page('window.lab.reset()');
    key(keys.toggle);
    await waitClicks(d);
    await delay(1300);
    key('Escape');
    await stopped(d);
    const state = await d.page('lab.state');
    const times = state.times;
    const measured = (1000 * (times.length - 1)) / (times.at(-1) - times[0]);
    console.log(cps, state.a, measured, state.esc, state.teardown);
    assert(state.a > 0 && !state.b);
    if (cps <= 100) assert(Math.abs(measured / cps - 1) < 0.25, 'rate field');
  }
  await popup(d);
  screenshot(d.family + '-stopped');
  await dismiss(d);
  key(keys.toggle);
  await until(
    () => d.page('document.documentElement.lastElementChild.localName==="div"'),
    'running',
  );
  key(keys.stop);
  await stopped(d);
} catch (error) {
  screenshot(d.family + '-failure');
  throw error;
} finally {
  await d.close();
}
