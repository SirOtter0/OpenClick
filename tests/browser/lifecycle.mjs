import assert from 'node:assert/strict';
import { launch, screenshot, key, until, delay } from './driver.mjs';
import { mouse, bindings, choose, hud, waitClicks, stopped } from './native.mjs';

const d = await launch(process.argv[2]);
const keys = bindings(d);
const count = () => d.page('lab.state.times.length');
const steady = async (duration) => {
  const from = await count();
  await delay(duration);
  assert.equal(await count(), from, 'unexpected event while inactive');
  return from;
};
const start = async () => {
  await d.page('lab.reset()');
  key(keys.toggle);
  await waitClicks(d, 3);
};
async function switchTab() {
  await start();
  const t = await d.create(d.url + '?second', false);
  await until(() => d.page('document.hidden'), 'tab switch');
  await delay(120);
  const before = await steady(550);
  assert.equal(await d.evaluate(t, 'lab.state.a+lab.state.b'), 0);
  await d.drop(t);
  await d.focusMain();
  assert.equal(await steady(400), before, 'return did not restart playback');
  key(keys.toggle);
  await waitClicks(d, before + 3);
  assert.equal(await d.page('lab.state.hidden'), 0);
  key(keys.stop);
  await stopped(d);
  console.log('✓ hidden pause, return, explicit resume, tab closed');
}
async function navigation() {
  for (const route of ["history.pushState(null,'','?view')", "location.hash='panel'"]) {
    await start();
    await d.page(route);
    await stopped(d);
  }
  console.log('✓ same-document routes');
  for (const url of [d.url, d.url + '?next', d.url + '?next']) {
    await start();
    await d.navigate(d.main, url);
    await until(() => d.page('!!window.lab'), 'new lab');
    assert.equal(await steady(500), 0);
    assert.equal(await hud(d), false);
    await d.focusMain();
    await d.authorize();
  }
  console.log('✓ navigation and refresh');
}
async function samePage() {
  await d.page(`(() => {
    const frame = document.body.appendChild(document.createElement('iframe'));
    frame.id = 'frame';
    frame.src = '?frame';
    return new Promise((ready) => (frame.onload = () => ready(null)));
  })()`);
  // Chromium reports each of these as a loading tab. The last one also counts
  // as a step in the history, even when it is repeated.
  for (const entry of [
    "document.getElementById('frame').src='?other'",
    "document.getElementById('frame').contentWindow.history.pushState(null,'','?third')",
    "history.replaceState({ scroll: 1 },'')",
    "Object.assign(document.createElement('a'),{href:'#'}).click()",
  ]) {
    await start();
    await d.page('(' + entry + ',null)');
    await delay(400);
    await waitClicks(d, (await count()) + 3);
    key(keys.stop);
    await stopped(d);
  }
  console.log('✓ playback goes on while a frame navigates and the page stays');
}
async function slowLink() {
  await d.page(`(() => {
    const { x, y, width, height } = document.getElementById('a').getBoundingClientRect();
    const link = document.body.appendChild(document.createElement('a'));
    link.href = '/slow';
    link.style.cssText = 'position:absolute;left:' + (x + scrollX) + 'px;top:' + (y + scrollY) +
      'px;width:' + width + 'px;height:' + height + 'px;background:#ffd9a8';
    return null;
  })()`);
  const asked = () => d.requests.filter((path) => path === '/slow').length;
  key(keys.toggle);
  await until(asked, 'request for the destination');
  await until(
    () => d.page('location.pathname==="/slow" && !!window.lab').catch(() => false),
    'arrival',
  );
  assert.equal(asked(), 1, 'clicks repeated the request');
  assert.equal(await steady(500), 0);
  assert.equal(await hud(d), false);
  await d.navigate(d.main, d.url);
  await until(() => d.page('!!window.lab'), 'new lab');
  await d.focusMain();
  await d.authorize();
  console.log('✓ a link with a slow destination is followed once');
}
async function indicator() {
  await start();
  await d.page('document.documentElement.lastElementChild.remove()');
  await stopped(d);
  key(keys.stop);
  key(keys.stop);
  await stopped(d);
  console.log('✓ indicator removal, repeated stop');
}
async function tabClose() {
  const original = d.main;
  d.main = await d.create(d.url + '?close', false);
  await d.focusMain();
  await d.authorize();
  await start();
  await d.drop(d.main);
  d.main = original;
  await d.focusMain();
  await steady(420);
  await start();
  key('Escape');
  await stopped(d);
  console.log('✓ closing an active session tab');
}
async function background() {
  await start();
  if (!d.ff) {
    const workers = async () =>
      (await d.dev.send('Target.getTargets')).targetInfos.filter(
        (t) =>
          t.type === 'service_worker' &&
          t.url.startsWith('chrome-extension://' + d.extensionId + '/'),
      );
    assert((await workers()).length);
    await until(async () => !(await workers()).length, 'worker idle unload', 65000);
    const a = await count();
    await waitClicks(d, a + 4);
    console.log('✓ actual Chromium worker termination during playback');
  } else {
    const a = await count();
    await delay(36000);
    assert((await count()) > a + 200);
    console.log('✓ 36s without popup or messages (event page lifetime not inspected)');
  }
  key(keys.stop);
  await stopped(d);
  console.log('✓ stop command after background inactivity');
}
async function invalidation() {
  if (!d.ff) {
    // Like a manual unpacked install, the throwaway Chromium profile needs
    // Developer mode to keep unpacked extensions enabled after runtime.reload.
    const manager = await d.create('chrome://extensions/', false);
    await delay(450);
    mouse(1365, 181);
    await delay(500);
    screenshot(d.family + '-developer-install');
    await d.drop(manager);
    await d.focusMain();
  }
  await start();
  if (d.ff) {
    await d.call('webExtension.uninstall', { extension: d.extensionId });
  } else {
    const ctx = await d.create(d.popup);
    await until(() => d.evaluate(ctx, '!!document.querySelector("h1")'), 'extension view');
    // Reload destroys the caller. A synchronous reload can tear down the CDP
    // target before it sends its reply. Also verify the actual disappearance.
    await d.evaluate(ctx, 'setTimeout(() => chrome.runtime.reload(), 50)');
    await until(
      async () => !(await d.contexts()).some((t) => t.targetId === ctx.targetId),
      'old extension context removed',
    );
  }
  await delay(2900);
  const last = await steady(700);
  console.log(d.ff ? 'Firefox uninstall' : 'Chromium extension reload', {
    last,
    remainingHost: await hud(d),
  });
  screenshot(d.family + '-invalidated');
  assert.equal(
    await d.page(
      'document.elementFromPoint(innerWidth/2,innerHeight-35)===document.documentElement.lastElementChild && document.documentElement.lastElementChild.localName==="div"',
    ),
    false,
    'no stale overlay accepts input',
  );
  assert(last > 0);
  if (!d.ff) {
    const manager = await d.create('chrome://extensions/', false);
    await delay(500);
    screenshot(d.family + '-manager');
    await d.drop(manager);
    await d.focusMain();
    await d.authorize();
    assert.equal(await steady(400), last);
    await start();
    key('Escape');
    await until(() => d.page('lab.state.esc!==null'), 'Escape reached the authorized page');
    await stopped(d);
    assert(
      await d.page('lab.state.times.at(-1)<=lab.state.esc'),
      'first Escape stops the new session',
    );
    console.log('✓ reload, manual restart and first Escape');
  }
}
try {
  console.log(d.version);
  await d.authorize();
  await choose(d);
  if (process.argv[3] !== 'invalidation') {
    await switchTab();
    await navigation();
    await samePage();
    await slowLink();
    await indicator();
    await tabClose();
    if (process.argv[3] !== 'quick') await background();
  }
  await invalidation();
} catch (error) {
  screenshot(d.family + '-lifecycle-failure');
  throw error;
} finally {
  await d.close();
}
