import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { launch, screenshot, key, x, until, delay } from './driver.mjs';
import { popup, choose, stopped, panel, bindings, toolbar, waitClicks, hud } from './native.mjs';

const d = await launch(process.argv[2]);
const keys = bindings(d);
try {
  console.log(d.version);
  await d.navigate(d.main, d.url + '?strict');
  await d.focusMain();
  await d.authorize();
  await choose(d);
  key(keys.toggle);
  await waitClicks(d, 3);
  assert(await hud(d));
  screenshot(d.family + '-strict');
  await toolbar(d, 104);
  await stopped(d);
  console.log('✓ strict page policy and visible toolbar Stop');
  await d.page("document.getElementById('a').disabled=true");
  await d.page('lab.reset()');
  key(keys.toggle);
  await until(() => hud(d), 'error bar');
  await delay(310);
  assert.equal(await d.page('lab.state.times.length'), 0);
  await popup(d);
  const check = (id, pattern) => {
    const file = panel(d, id);
    const input = execFileSync('convert', [
      file,
      '+repage',
      '-crop',
      '280x36+52+64',
      '-channel',
      'G',
      '-separate',
      '-resize',
      '300%',
      'png:-',
    ]);
    const text = execFileSync('tesseract', ['stdin', 'stdout', '--psm', '7'], {
      input,
      encoding: 'utf8',
    });
    assert.match(text, pattern);
  };
  check('disabled', /target is covered or disabled/i);
  key('Escape');
  await delay(300);
  key(keys.stop);
  await stopped(d);
  console.log('✓ disabled point refused with an explanation');
  // Browser-owned surfaces must not be scripted. Only the extension action is inspected.
  let reserved;
  if (d.ff) {
    key('ctrl+t');
    await delay(350);
    key('ctrl+l');
    x('type', 'about:addons');
    key('Return');
    reserved = await until(
      async () => (await d.contexts()).find((c) => c.url === 'about:addons')?.context,
      'Firefox Add-ons Manager',
    );
  } else reserved = await d.create('chrome://extensions/', false);
  await delay(750);
  await popup(d);
  check('restricted', /regular web page|Open a regular/i);
  key('Escape');
  await delay(180);
  await d.drop(reserved);
  await d.focusMain();
  assert.equal(await d.page('lab.state.times.length'), 0);
  console.log('✓ restricted browser page rejected');
} catch (error) {
  screenshot(d.family + '-surfaces-failure');
  throw error;
} finally {
  await d.close();
}
