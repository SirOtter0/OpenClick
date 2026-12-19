import assert from 'node:assert/strict';
import path from 'node:path';
import { screenshot, key, x, delay, until } from './driver.mjs';
import { mouse, popup, press } from './native.mjs';
export const closeExtras = async (d) => {
  mouse(60, 300);
  await delay(240);
  mouse(60, 300);
  await until(() => d.page('document.hasFocus()'), 'fixture focus');
};
export const openProfiles = async (d) => {
  await popup(d);
  await press(d, 324, 30);
};

export async function upload(d, source, count, observe) {
  assert.equal(path.dirname(source), d.downloads);
  assert(source.endsWith('.json'));
  await openProfiles(d);
  await press(d, 99, 229 + (count - 1) * 43, 740);
  screenshot(d.family + '-chooser');
  if (!d.ff) {
    const wins = x('search', '--onlyvisible', '--name', '.+')
      .split('\n')
      .filter((w) => w !== d.windowId);

    const dialog =
      wins.find((w) => /1124x/.test(x('getwindowgeometry', w))) ??
      wins.find((w) => /Open|File/i.test(x('getwindowname', w)));
    assert(dialog);
    x('windowfocus', dialog);
  }
  key('ctrl+l');
  await delay(250);
  x('type', '--delay', 8, source);
  await delay(350);
  key('Return');
  await delay(1200);
  screenshot(d.family + '-imported');
  observe?.();
  if (!d.ff) x('windowfocus', d.windowId);
  await closeExtras(d);
}
