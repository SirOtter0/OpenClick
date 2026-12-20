import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, screenshot, x, key, until, delay } from '../../tests/browser/driver.mjs';
import {
  bindings,
  choose,
  mouse,
  press,
  rate,
  stopped,
  waitClicks,
} from '../../tests/browser/native.mjs';
import { openProfiles } from '../../tests/browser/transfers.mjs';

// A confirmed file in an old tab must not be able to replace a more recent
// profile selection. Interleave native actions at the confirmation boundary.
async function exercise(family) {
  const d = await launch(family);
  const title = (stage) =>
    until(() => x('getwindowname', d.windowId).includes('OpenClick · ' + stage), stage);
  try {
    console.log(family, d.version);
    await d.authorize();
    await choose(d);
    const file = join(d.downloads, 'review.json');
    copyFileSync('docs/examples/Lab-AAB.json', file);
    await openProfiles(d);
    await press(d, 99, 229, 750);
    await title('Import JSON');
    x('windowfocus', d.windowId);
    key('Return');
    await delay(800);
    if (!d.ff) {
      const windows = x('search', '--onlyvisible', '--name', '.+')
        .split('\n')
        .filter((w) => w !== d.windowId);
      const chooser =
        windows.find((w) => /1124x/.test(x('getwindowgeometry', w))) ??
        windows.find((w) => /Open|File/i.test(x('getwindowname', w)));
      assert(chooser);
      x('windowfocus', chooser);
    }
    key('ctrl+l');
    await delay(250);
    x('type', '--delay', 8, file);
    await delay(350);
    key('Return');
    await title('Review profile');
    await delay(350);

    await d.focusMain();
    await delay(220);
    await rate(d, 19);
    await delay(500);
    if (d.ff) mouse(302, 22);
    else key('ctrl+2');
    await title('Review profile');
    await delay(350);
    key('Tab');
    await delay(180);
    key('Return');
    await title('Import failed');
    await delay(260);
    screenshot(family + '-revision-rejected');
    const input = execFileSync('convert', [
      'artifacts/' + family + '-revision-rejected.png',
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
    assert.match(text, /profile changed elsewhere/i);
    assert.equal(await d.page('lab.state.times.length'), 0);
    console.log(
      '✓ stale approval in the review tab rejected after editing the active profile in another tab, zero actions',
    );

    key('Return');
    await title('Import JSON');
    await delay(320);
    key('Tab');
    key('Return');
    await until(() => d.page('document.hasFocus()'), 'return to lab');
    assert.equal(await d.page('lab.state.times.length'), 0);
    key(bindings(d).toggle);
    await waitClicks(d, 38);
    key(bindings(d).stop);
    const final = await stopped(d);
    const { a, b, times } = await d.page('lab.state');
    assert.equal(a, final);
    assert.equal(b, 0);
    const cps = (1000 * (final - 1)) / (times.at(-1) - times[0]);
    assert(Math.abs(cps - 19) < 3);
    console.log(
      '✓ reload and cancel, explicit start retained point A and the new 19 CPS, measured',
      cps.toFixed(2),
    );
  } catch (e) {
    screenshot(family + '-conflict-failure');
    throw e;
  } finally {
    await d.close();
  }
}
const family = process.argv[2] ?? 'both';
assert(['chrome', 'firefox', 'both'].includes(family));
for (const current of family === 'both' ? ['chrome', 'firefox'] : [family]) await exercise(current);
