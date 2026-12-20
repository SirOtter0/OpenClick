import assert from 'node:assert/strict';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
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

export async function upload(d, source, count, rejection) {
  assert.equal(path.dirname(source), d.downloads);
  assert(source.endsWith('.json'));
  await openProfiles(d);
  await press(d, 99, 229 + (count - 1) * 43, 740);
  const title = () => x('getwindowname', d.windowId);
  const stage = async (label) => {
    try {
      await until(() => title().includes('OpenClick · ' + label), label);
    } catch (error) {
      screenshot(d.family + '-import-failure');
      throw new Error('Expected ' + label + ', saw ' + title(), { cause: error });
    }
  };
  await stage('Import JSON');
  x('windowfocus', d.windowId);
  await delay(240);
  screenshot(d.family + '-import-open');
  key('Return');
  await delay(750);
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
  x('windowfocus', d.windowId);
  if (rejection) {
    await stage('Import failed');
    const name = d.family + '-future-rejected';
    screenshot(name);
    const file = 'artifacts/' + name + '.png';
    const input = execFileSync('convert', [
      file,
      '-crop',
      '560x500+420+235',
      '+repage',
      '-resize',
      '220%',
      'png:-',
    ]);
    const text = execFileSync('tesseract', ['stdin', 'stdout', '--psm', '6'], {
      input,
      encoding: 'utf8',
    });
    assert.match(text, rejection);
    key('Tab');
  } else {
    await stage('Review profile');
    screenshot(d.family + '-import-review');
    const before = await d.page('lab.state.times.length');
    // Focus starts on the review title. Tab and Enter explicitly approve the import.
    key('Tab');
    await delay(150);
    key('Return');
    await stage('Profile imported');
    assert.equal(await d.page('lab.state.times.length'), before, 'import must be passive');
    await delay(200);
    screenshot(d.family + '-imported');
  }
  key('Return');
  await until(() => d.page('document.hasFocus()'), 'return from profile import');
  await delay(220);
}
