import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { launch, screenshot, key, until, delay } from '../../tests/browser/driver.mjs';
import {
  bindings,
  choose,
  dismiss,
  mouse,
  panel,
  popup,
  press,
  stopped,
  waitClicks,
} from '../../tests/browser/native.mjs';

async function exercise(family) {
  const d = await launch(family);
  const keys = bindings(d);
  const openKeys = async () => {
    await popup(d);
    await press(d, 361, 30);
    await press(d, 131, 361);
  };
  try {
    console.log(family, d.version);
    await d.authorize();
    await choose(d);
    await openKeys();
    await press(d, 190, 367, 1100);
    screenshot(family + '-command-manager');
    const address = d.ff ? 'about:addons' : 'chrome://extensions/shortcuts';
    await until(
      async () => (await d.contexts()).find((c) => c.url.startsWith(address)),
      'shortcut manager',
    );
    assert.equal(await d.page('lab.state.times.length'), 0);
    console.log('✓ Manage shortcuts opened', address);
    if (d.ff) {
      // Firefox may keep the extension action above the right side of the
      // shortcut settings until the user clicks elsewhere.
      mouse(540, 521);
      await delay(350);
      mouse(744, 276);
    } else {
      mouse(761, 534);
    }
    await delay(300);
    key('ctrl+shift+9');
    await delay(650);
    screenshot(family + '-command-set');
    key('ctrl+w');
    await d.focusMain();
    await delay(450);
    await openKeys();
    const shot = panel(d, 'command-changed');
    // OCR the assigned key itself. Full-panel OCR confuses small plus signs.
    const input = execFileSync('convert', [
      shot,
      '+repage',
      '-crop',
      '73x16+288+77',
      '+repage',
      '-resize',
      '400%',
      '-colorspace',
      'Gray',
      '-threshold',
      '65%',
      '-bordercolor',
      'white',
      '-border',
      '6',
      'png:-',
    ]);
    const text = execFileSync('tesseract', ['stdin', 'stdout', '--psm', '7'], {
      input,
      encoding: 'utf8',
    });
    assert.equal(text.trim(), 'Ctrl+Shift+9');
    await dismiss(d);
    assert.equal(await d.page('lab.state.times.length'), 0);
    key('ctrl+shift+9');
    await waitClicks(d, 5);
    key('ctrl+shift+9');
    await delay(250);
    const paused = await d.page('lab.state.times.length');
    await delay(650);
    assert.equal(await d.page('lab.state.times.length'), paused);
    key('ctrl+shift+9');
    await waitClicks(d, paused + 4);
    key(keys.stop);
    const final = await stopped(d);
    assert.equal(await d.page('lab.state.a'), final);
    assert.equal(await d.page('lab.state.b+lab.state.hidden'), 0);
    console.log(
      '✓ Ctrl+Shift+9 shown in the popup, start, pause and resume on A, default Stop retained',
    );
  } catch (e) {
    screenshot(family + '-command-failure');
    throw e;
  } finally {
    await d.close();
  }
}
const family = process.argv[2] ?? 'both';
assert(['chrome', 'firefox', 'both'].includes(family));
for (const current of family === 'both' ? ['chrome', 'firefox'] : [family]) await exercise(current);
