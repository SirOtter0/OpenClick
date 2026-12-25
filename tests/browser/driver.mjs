import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';
import path from 'node:path';
import { serve } from './server.mjs';

export { delay };
// One OCR thread is enough. More only compete when several suites run at once.
process.env.OMP_THREAD_LIMIT ??= '1';
// Firefox needs a UTF-8 locale to give its window titles to xdotool unchanged.
if (!/utf-?8/i.test(process.env.LC_ALL || process.env.LC_CTYPE || process.env.LANG || ''))
  process.env.LC_ALL = 'C.UTF-8';

export async function until(fn, title = 'condition', timeout = 6000) {
  const start = Date.now();
  let last;
  while (Date.now() - start < timeout) {
    last = await fn();
    if (last) return last;
    await delay(50);
  }
  throw Error('Timed out waiting for ' + title + ': ' + JSON.stringify(last));
}

function terminal(child, debug) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Browser endpoint timed out')), 20000);
    child.once('exit', (code) => {
      clearTimeout(timeout);
      reject(new Error('Browser exited ' + code));
    });
    child.on('error', reject);
    for (const stream of [child.stderr, child.stdout])
      stream.on('data', (data) => {
        const log = String(data);
        if (debug && /JavaScript error|Extension error|FATAL|DENIED|Error: /.test(log))
          console.log(log.trim().slice(0, 250));
        const m = log.match(/listening on (ws:\/\/[^\s]+)/i);
        if (m) {
          clearTimeout(timeout);
          resolve(m[1]);
        }
      });
  });
}

async function transport(endpoint) {
  const sock = new WebSocket(endpoint);
  await new Promise((ok, no) => {
    sock.onopen = ok;
    sock.onerror = no;
  });
  let id = 0;
  const pending = new Map();
  sock.onmessage = (e) => {
    const result = JSON.parse(e.data);
    const item = pending.get(result.id);
    if (!item) return;
    pending.delete(result.id);
    clearTimeout(item.timeout);
    if (result.error)
      item.reject(new Error(result.error.message ?? result.error + ': ' + result.message));
    else item.resolve(result.result);
  };
  const call = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const n = ++id;
      const timeout = setTimeout(() => {
        pending.delete(n);
        reject(Error('Browser timeout ' + method));
      }, 15000);
      pending.set(n, { resolve, reject, timeout });
      sock.send(JSON.stringify({ id: n, method, params, sessionId }));
    });
  return { call, close: () => sock.close() };
}

// Only test input in the disposable Xvfb instance started for this test job.
export function x(...args) {
  assert.match(process.env.XAUTHORITY ?? '', /xvfb-run/);
  return execFileSync('xdotool', args.map(String), { encoding: 'utf8' }).trim();
}
export const key = (combo) => x('key', combo);
export function screenshot(name) {
  assert.match(process.env.XAUTHORITY ?? '', /xvfb-run/);
  execFileSync('import', ['-window', 'root', 'artifacts/' + name + '.png']);
}

export async function launch(family, { debug = false, playwright = false, firefoxXpi } = {}) {
  assert(['chrome', 'firefox'].includes(family));
  const ff = family === 'firefox';
  fs.mkdirSync('artifacts', { recursive: true });
  const prof = fs.mkdtempSync(path.resolve('artifacts/profile-'));
  const lab = await serve();
  const dir = path.resolve('.output/' + family + '-mv3');
  const { version } = JSON.parse(fs.readFileSync('package.json', 'utf8'));
  const { id } =
    JSON.parse(fs.readFileSync(dir + '/manifest.json')).browser_specific_settings?.gecko ?? {};
  // Isolate actual JSON export/import traffic from the operator's files.
  const downloads = path.join(prof, 'transfers');
  fs.mkdirSync(downloads);
  if (ff) {
    fs.writeFileSync(
      prof + '/user.js',
      'user_pref("browser.download.folderList", 2);\n' +
        'user_pref("browser.download.dir", ' +
        JSON.stringify(downloads) +
        ');\n',
    );
  } else {
    fs.mkdirSync(path.join(prof, 'Default'));
    fs.writeFileSync(
      path.join(prof, 'Default', 'Preferences'),
      JSON.stringify({
        download: { default_directory: downloads },
        // The sign-in hint shrinks after a while and moves an open popup with it.
        signin: { allowed: false },
      }),
    );
  }
  const child = spawn(
    ff
      ? process.env.FIREFOX_BIN || 'firefox'
      : process.env.CHROMIUM_BIN || chromium.executablePath(),
    ff
      ? ['--profile', prof, '--no-remote', '--remote-debugging-port', '0', lab.url]
      : [
          '--no-first-run',
          '--no-default-browser-check',
          '--remote-debugging-port=0',
          '--user-data-dir=' + prof,
          '--window-size=1380,920',
          '--load-extension=' + dir,
          lab.url,
        ],
    { stdio: ['ignore', 'pipe', 'pipe'] },
  );
  let end;
  const close = async () => {
    try {
      await end?.();
    } finally {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill('SIGTERM');
        await Promise.race([
          once(child, 'exit').catch(() => {}),
          delay(3000, undefined, { ref: false }),
        ]);
      }
      lab.close();
      if (child.exitCode !== null || child.signalCode !== null)
        fs.rmSync(prof, { force: true, recursive: true, maxRetries: 3 });
    }
  };
  const { url, requests } = lab;
  const driver = { family, ff, close, url, requests, pid: child.pid, downloads };
  try {
    const endpoint = await terminal(child, debug);
    if (ff) {
      const remote = await transport(endpoint + '/session');
      const { call } = remote;
      const { capabilities } = await call('session.new', { capabilities: { alwaysMatch: {} } });
      end = remote.close;
      driver.call = call;
      driver.version = capabilities.browserVersion;
      const pkg = 'OpenClick-' + version + '-firefox-unsigned.xpi';
      const ext = await call('webExtension.install', {
        extensionData: { type: 'path', path: firefoxXpi ?? path.resolve('dist', pkg) },
      });
      assert.equal(ext.extension, id);
      driver.extensionId = id;
      driver.contexts = async () => (await call('browsingContext.getTree')).contexts;
      driver.main = await until(
        async () => (await driver.contexts()).find((c) => c.url === lab.url)?.context,
        'Firefox fixture',
      );
      driver.evaluate = async (context, expression) => {
        const result = await call('script.evaluate', {
          target: { context },
          expression: '(async()=>JSON.stringify(await (' + expression + ')))()',
          awaitPromise: true,
        });
        if (result.type === 'exception')
          throw new Error(result.exceptionDetails.text + ' at ' + expression.slice(0, 130));
        return result.result.value === undefined ? undefined : JSON.parse(result.result.value);
      };
      driver.navigate = async (context, url) =>
        call('browsingContext.navigate', { context, url, wait: 'complete' });
      driver.create = async (url, background = true) => {
        const { context } = await call('browsingContext.create', { type: 'tab', background });
        await driver.navigate(context, url);
        return context;
      };
      driver.focus = (context) => call('browsingContext.activate', { context });
      driver.drop = (context) => call('browsingContext.close', { context });
    } else if (!playwright) {
      // Playwright emulates document focus. Direct CDP preserves Page Visibility,
      // real tab deactivation, keyboard focus and the browser's own download path.
      const remote = await transport(endpoint);
      const send = remote.call;
      end = remote.close;
      driver.dev = { send };
      driver.version = (await send('Browser.getVersion')).product.split('/')[1];
      driver.contexts = async () => (await send('Target.getTargets')).targetInfos;
      const connect = async (targetId) => {
        const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
        return { targetId, sessionId };
      };
      driver.main = await connect(
        await until(
          async () => (await driver.contexts()).find((t) => t.url === lab.url)?.targetId,
          'Chromium fixture',
        ),
      );
      driver.evaluate = async (page, expression) => {
        const result = await send(
          'Runtime.evaluate',
          { expression, returnByValue: true, awaitPromise: true },
          page.sessionId,
        );
        if (result.exceptionDetails)
          throw new Error(
            result.exceptionDetails.exception?.description ?? 'fixture evaluation failed',
          );
        return result.result.value;
      };
      driver.navigate = async (page, url) => {
        const before = await driver.evaluate(page, 'performance.timeOrigin');
        await send('Page.navigate', { url }, page.sessionId);
        await until(
          async () =>
            driver
              .evaluate(
                page,
                'document.readyState==="complete" && performance.timeOrigin!==' + before,
              )
              .catch(() => false),
          'page loaded',
        );
      };
      driver.create = async (url, background = true) => {
        const { targetId } = await send('Target.createTarget', { url, background });
        const page = await connect(targetId);
        await until(
          async () =>
            driver
              .evaluate(
                page,
                'document.readyState==="complete" && location.href===' + JSON.stringify(url),
              )
              .catch(() => false),
          'new tab ready',
        );
        return page;
      };
      driver.focus = (page) => send('Target.activateTarget', { targetId: page.targetId });
      driver.drop = (page) => send('Target.closeTarget', { targetId: page.targetId });
    } else {
      const browser = await chromium.connectOverCDP(endpoint, { noDefaults: true });
      const dev = await browser.newBrowserCDPSession();
      const context = browser.contexts()[0];
      end = () => browser.close();
      driver.dev = dev;
      driver.context = context;
      driver.version = browser.version();
      driver.contexts = () => context.pages();
      driver.main = await until(
        () => context.pages().find((p) => p.url() === lab.url),
        'Chromium fixture',
      );
      driver.evaluate = (page, expression) => page.evaluate(expression);
      driver.navigate = (page, url) => page.goto(url);
      driver.create = async (url, background = true) => {
        const prev = new Set(context.pages());
        await dev.send('Target.createTarget', { url, background });
        return until(
          () => context.pages().find((p) => !prev.has(p) && p.url() === url),
          'new Chromium tab',
        );
      };
      driver.focus = (page) => page.bringToFront();
      driver.drop = (page) => page.close();
    }
    driver.page = (expression) => driver.evaluate(driver.main, expression);
    await until(() => driver.page('!!window.lab'), 'loopback lab');
    await delay(500);
    const wins = x('search', '--onlyvisible', '--name', 'Click Lab');
    driver.windowId = wins.split('\n')[0];
    driver.focusMain = async () => {
      await driver.focus(driver.main);
      x('windowfocus', driver.windowId);
      await delay(100);
    };
    await driver.focusMain();
    driver.openNative = async () => {
      key('alt+shift+o');
      await delay(600);
      if (!ff) {
        const targets = (await driver.dev.send('Target.getTargets')).targetInfos;
        const item = targets.find(
          (t) => t.url.endsWith('/popup.html') && t.url.startsWith('chrome-extension://'),
        );
        assert(item, 'Chromium action popup');
        driver.popup = item.url;
        driver.extensionId = new URL(item.url).host;
      }
    };
    driver.authorize = async () => {
      await driver.openNative();
      key('Escape');
      await delay(200);
    };
    return driver;
  } catch (error) {
    await close();
    throw error;
  }
}
