import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { launch, screenshot, x, key, until, delay } from '../../tests/browser/driver.mjs';
import { bindings, choose, hud, mouse, stopped, waitClicks } from '../../tests/browser/native.mjs';

// A notice, such as the one of a managed browser, moves the card of the
// extension down. Look for its switch in the column where it always is.
function chromeSwitch() {
  assert.match(process.env.XAUTHORITY ?? '', /xvfb-run/);
  const top = 540;
  const column = execFileSync('import', [
    '-window',
    'root',
    '-crop',
    '1x68+748+' + top,
    '-depth',
    '8',
    'rgb:-',
  ]);
  const rows = [];
  for (let i = 0; i < column.length; i += 3)
    if (column[i] < 60 && column[i + 2] > 170) rows.push(top + i / 3);
  assert(rows.length >= 12 && rows.length <= 20, 'enabled switch in the extension manager');
  return Math.round((rows[0] + rows.at(-1)) / 2);
}
async function exercise(family) {
  const d = await launch(family);
  const keys = bindings(d);
  try {
    console.log(family, d.version);
    await d.authorize();
    await choose(d);
    const title = d.ff ? 'Mozilla Firefox' : 'Chrome';
    key('ctrl+n');
    await delay(800);
    const monitor = await until(
      () =>
        x('search', '--onlyvisible', '--name', title)
          .split('\n')
          .find((id) => id !== d.windowId),
      'second window',
    );
    x('windowfocus', monitor);
    await delay(250);
    key('ctrl+l');
    const address = d.ff ? 'about:addons' : 'chrome://extensions/';
    x('type', address);
    key('Return');
    await until(
      async () => (await d.contexts()).some((c) => c.url.startsWith(address)),
      'extension manager',
    );
    await delay(1300);
    if (d.ff) mouse(107, 255);
    else mouse(1374, 191);
    await delay(700);
    screenshot(family + '-details-manager');
    const hit = 'document.elementFromPoint(innerWidth/2,innerHeight-35)';
    // Keep references to the individual hosts. Firefox can leave an inert
    // element from a destroyed content script until the next navigation.
    const saveHost = (name) =>
      d.page('((window.' + name + '=document.documentElement.lastElementChild)===' + hit + ')');
    await d.focusMain();
    x('windowraise', d.windowId);
    x('windowmove', d.windowId, 0, 610);
    await delay(250);
    assert(await d.page('document.hasFocus() && !document.hidden'));
    key(keys.toggle);
    await waitClicks(d, 4);
    assert(await hud(d));
    assert(await saveHost('initialHost'));
    const count = () => d.page('lab.state.times.length');
    const before = await count();
    x('windowfocus', monitor);
    await delay(360);
    assert.equal(await d.page('document.hidden'), false);
    assert((await count()) > before);
    const location = d.ff ? [902, 278] : [756, chromeSwitch()];
    mouse(...location);
    await delay(3200);
    screenshot(family + '-disabled-live');
    const final = await count();
    const remains = await d.page('initialHost.isConnected');
    assert(await d.page('initialHost!==' + hit));
    console.log('Initial host connected after disable', remains, 'accepts input', false);
    await delay(1200);
    assert.equal(await count(), final);
    console.log('✓ disabled during visible playback and stable for 1.2 s, total', final);
    mouse(...location);
    await delay(800);
    screenshot(family + '-enabled-live');
    await d.focusMain();
    x('windowraise', d.windowId);
    x('windowmove', d.windowId, 10, 10);
    await delay(800);
    assert.equal(await count(), final);
    await d.authorize();
    assert.equal(await count(), final);
    key(keys.toggle);
    await waitClicks(d, final + 4);
    assert(await saveHost('replacementHost'));
    assert(await d.page('initialHost!==replacementHost'));
    key('Escape');
    await until(() => d.page('lab.state.esc!==null'), 'Escape received by the lab');
    await until(
      () => d.page('!replacementHost.isConnected'),
      'active toolbar removed after first Escape',
    );
    if (!remains) await stopped(d);
    const after = await count();
    await delay(1200);
    assert.equal(await count(), after);
    assert(await d.page('initialHost!==' + hit));
    assert(await d.page('lab.state.times.at(-1)<=lab.state.esc'));
    assert.equal(await d.page('lab.state.b+lab.state.hidden'), 0);
    console.log(
      '✓ re-enabling did not restart playback, explicit start on A and the first Escape worked',
    );
  } catch (e) {
    screenshot(family + '-disable-failure');
    throw e;
  } finally {
    await d.close();
  }
}
const family = process.argv[2] ?? 'both';
assert(['chrome', 'firefox', 'both'].includes(family));
for (const current of family === 'both' ? ['chrome', 'firefox'] : [family]) await exercise(current);
