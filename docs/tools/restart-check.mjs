// Exercise a real browser process restart, reusing only this run's throwaway
// Chromium profile. The live process exits with an active session.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { chromium } from 'playwright';
import { launch, screenshot, x, key, until, delay } from '../../tests/browser/driver.mjs';
import {
  bindings,
  center,
  choose,
  hud,
  mouse,
  rate,
  stopped,
  waitClicks,
} from '../../tests/browser/native.mjs';

const d = await launch('chrome');
const profile = dirname(d.downloads);
assert(profile.startsWith(resolve('artifacts') + '/profile-'));
const keys = bindings(d);
let second, browser;
try {
  console.log('chrome', d.version);
  await d.authorize();
  // Same developer-mode setting as in the local installation instructions.
  const manager = await d.create('chrome://extensions/', false);
  await delay(550);
  mouse(1365, 181);
  await delay(400);
  await d.drop(manager);
  await d.focusMain();
  await choose(d);
  await rate(d, 17);
  key(keys.toggle);
  await waitClicks(d, 8);
  assert(await hud(d));
  assert.equal(await d.page('lab.state.b'), 0);
  await d.dev.send('Browser.close');
  await until(
    () => {
      try {
        process.kill(d.pid, 0);
        return false;
      } catch (e) {
        if (e.code !== 'ESRCH') throw e;
        return true;
      }
    },
    'original process exit',
    10000,
  );
  console.log('✓ closed the first browser while the lab was receiving actions on A');

  second = spawn(
    process.env.CHROMIUM_BIN || chromium.executablePath(),
    [
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
      '--user-data-dir=' + profile,
      '--window-size=1380,920',
      '--load-extension=' + resolve('.output/chrome-mv3'),
      d.url,
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] },
  );
  let endpoint;
  second.stderr.on('data', (d) => {
    const found = String(d).match(/listening on (ws:\/\/[^\s]+)/i);
    if (found) endpoint = found[1];
  });
  await until(() => endpoint, 'new Chromium endpoint', 15000);
  browser = await chromium.connectOverCDP(endpoint);
  assert.equal(browser.version(), d.version);
  const ctx = browser.contexts()[0];
  const page = await until(() => ctx.pages().find((p) => p.url() === d.url), 'reopened lab');
  const current = { page: (expression) => page.evaluate(expression) };
  await page.waitForFunction(() => !!window.lab);
  await page.bringToFront();
  const windowId = x('search', '--onlyvisible', '--name', 'Click Lab').split('\n')[0];
  x('windowfocus', windowId);
  await delay(1200);
  assert.equal(await hud(current), false);
  assert.equal(await current.page('lab.state.times.length'), 0);
  key('alt+shift+o');
  await delay(770);
  screenshot('chrome-restart-panel');
  key('Escape');
  await delay(430);
  assert.equal(await current.page('lab.state.times.length'), 0);
  console.log('✓ same profile and build after restart, zero actions on load or opening the popup');

  x('mousemove', ...(await center(current, 'b')));
  key(keys.toggle);
  await waitClicks(current, 34);
  key(keys.stop);
  const last = await stopped(current);
  const { a, b, times } = await current.page('lab.state');
  assert(a >= 34 && b === 0);
  const measured = (1000 * (times.length - 1)) / (times.at(-1) - times[0]);
  assert(Math.abs(measured - 17) < 3);
  await delay(1000);
  assert.equal(await current.page('lab.state.times.length'), last);
  console.log(
    '✓ explicit start, restored A with cursor over B, 17 CPS requested, received',
    measured.toFixed(2),
    'and stable stop',
  );
} catch (error) {
  screenshot('chrome-restart-failure');
  throw error;
} finally {
  if (second) {
    await browser
      ?.newBrowserCDPSession()
      .then((session) => session.send('Browser.close'))
      .catch(() => {});
    await browser?.close().catch(() => {});
    if (second.exitCode === null && second.signalCode === null) {
      await delay(400);
      if (second.exitCode === null && second.signalCode === null) second.kill('SIGTERM');
      await until(
        () => second.exitCode !== null || second.signalCode !== null,
        'second process exit',
      );
    }
  }
  await d.close();
}
