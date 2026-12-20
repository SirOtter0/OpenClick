import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { launch, key, until, delay, x } from '../../tests/browser/driver.mjs';
import { bindings, choose, stopped, waitClicks } from '../../tests/browser/native.mjs';

// Capture the status row only. Avoid storing the temporary extension's UUID.
function backgroundStatus(stage) {
  const shot = 'artifacts/event-' + stage + '-row.png';
  assert.match(process.env.XAUTHORITY ?? '', /xvfb-run/);
  execFileSync('import', [
    '-window',
    'root',
    '-crop',
    d.version.startsWith('142.') ? '634x32+340+560' : '626x28+342+536',
    shot,
  ]);
  const text = execFileSync('tesseract', [shot, 'stdout', '--psm', '7'], {
    encoding: 'utf8',
  }).trim();
  console.log(stage, text);
  return text;
}

const d = await launch('firefox');
try {
  console.log('Firefox', d.version);
  await d.authorize();
  // Read only the visible status provided by Firefox in a second window.
  key('ctrl+n');
  await delay(700);
  const monitor = await until(
    () =>
      x('search', '--onlyvisible', '--name', 'Mozilla Firefox')
        .split('\n')
        .find((id) => id !== d.windowId),
    'second Firefox window',
  );
  x('windowfocus', monitor);
  await delay(250);
  key('ctrl+l');
  x('type', 'about:debugging#/runtime/this-firefox');
  key('Return');
  await until(
    async () =>
      (await d.contexts()).some((c) => c.context !== d.main && c.url.startsWith('about:debugging')),
    'Firefox extension manager',
  );
  await delay(1200);
  await d.focusMain();
  x('windowraise', d.windowId);
  x('windowmove', d.windowId, 0, 0);
  await delay(300);
  await choose(d);
  key(bindings(d).toggle);
  await waitClicks(d, 3);
  const count = () => d.page('lab.state.times.length');
  x('windowmove', d.windowId, 0, d.version.startsWith('142.') ? 610 : 575);
  await delay(350);
  assert(await d.page('document.hasFocus() && !document.hidden'));
  const before = await count();
  const beforeStatus = backgroundStatus('before');
  await delay(40000);
  const idleStatus = backgroundStatus('idle');
  const n = await count();
  assert(n > before + 200, 'playback continued during idle interval');
  await waitClicks(d, n + 4);
  key(bindings(d).stop);
  const final = await stopped(d);
  await delay(500);
  const afterStatus = backgroundStatus('after');
  console.log('Actions at start, after idle and after Stop', before, n, final);
  assert(final >= n + 4);
  assert.match(beforeStatus, /Background script.*Running/i);
  assert.match(idleStatus, /Background script.*Stopped/i);
  assert.match(afterStatus, /Background script.*Running/i);
  assert.equal(await d.page('lab.state.hidden'), 0);
  console.log('✓ event page stopped during playback, continued receipt, wake and stable stop');
} finally {
  await d.close();
}
