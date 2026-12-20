// An optional alternative for sites where a visible, unfocused Firefox
// window is more useful than a throttled hidden tab. Keep both windows visible.
import assert from 'node:assert/strict';
import { launch, key, until, delay, x, screenshot } from '../../tests/browser/driver.mjs';
import {
  bindings,
  choose,
  popup,
  press,
  dismiss,
  stopped,
  waitClicks,
} from '../../tests/browser/native.mjs';

const d = await launch('firefox');
try {
  console.log('firefox', d.version, '· two visible windows · 10 requested CPS');
  x('windowmove', d.windowId, 0, 0, 'windowsize', d.windowId, 700, 930);
  const { context: other } = await d.call('browsingContext.create', { type: 'window' });
  await d.navigate(other, d.url + '?second');
  const second = await until(
    () =>
      x('search', '--onlyvisible', '--name', 'Click Lab')
        .split('\n')
        .find((id) => id !== d.windowId),
    'second window',
  );
  x('windowsize', second, 700, 930, 'windowmove', second, 714, 0);
  await d.focusMain();
  await delay(350);
  await d.authorize();
  await choose(d);
  await popup(d);
  await press(d, 284, 451, 300);
  key('Tab');
  key('Return');
  await waitClicks(d, 3);
  await dismiss(d);
  await d.focus(other);
  x('windowfocus', second);
  const visibleWithoutFocus = () => d.page('!document.hidden && !document.hasFocus()');
  await until(visibleWithoutFocus, 'visible and unfocused');
  const start = await d.page('lab.state.times.length');
  await delay(6000);
  assert(await visibleWithoutFocus());
  const half = await d.page('lab.state.times.length');
  const { context: next } = await d.call('browsingContext.create', {
    type: 'tab',
    referenceContext: other,
  });
  await d.navigate(next, d.url + '?third');
  await d.focus(next);
  x('windowfocus', second);
  await until(
    () => d.evaluate(next, 'document.hasFocus() && !document.hidden'),
    'new tab has focus',
  );
  assert(await visibleWithoutFocus());
  await delay(6000);
  screenshot('firefox-side-by-side');
  assert(await visibleWithoutFocus());
  const { times, b, hidden } = await d.page('lab.state');
  assert(half > start + 2 && times.length > half + 2);
  assert.equal(hidden, 0);
  assert.equal(b, 0);
  const sample = times.slice(start);
  const rate = (1000 * (sample.length - 1)) / (sample.at(-1) - sample[0]);
  console.log('✓ source visible without focus, before and after a tab change in the second window');
  console.log('✓', sample.length, 'actions on A,', rate.toFixed(3), 'CPS between first and last');
  key(bindings(d).stop);
  const last = await stopped(d);
  await delay(1100);
  assert.equal(await d.page('lab.state.a'), last);
  for (const context of [other, next])
    assert.deepEqual(
      await d.evaluate(context, '[lab.state.a,lab.state.b,lab.state.trusted]'),
      [0, 0, 0],
    );
  console.log('✓ no actions in either other tab, stop from second window stable at', last);
} catch (error) {
  screenshot('firefox-windows-failure');
  throw error;
} finally {
  await d.close();
}
