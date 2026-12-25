// Real Firefox backup and restore, using the original 1.0.0 build as input.
// CONTRIBUTING.md explains how to rebuild it from the history.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch, screenshot, key, x, delay, until } from './driver.mjs';
import {
  choose,
  dismiss,
  popup,
  press,
  rate,
  selectItem,
  panel,
  stopped,
  waitClicks,
} from './native.mjs';
import { openProfiles, closeExtras, upload } from './transfers.mjs';

assert.equal(process.argv[2], 'firefox');
assert(process.argv[3], 'Supply the 1.0.0 XPI as the last argument.');
const old = resolve(process.argv[3]);
assert.equal(
  createHash('sha256').update(readFileSync(old)).digest('hex'),
  '1cf0495ed0633ad4aec959756e2209eb23eb23cbad26f77127d6ff3b8c7afe22',
  'Expected the verified OpenClick 1.0.0 XPI',
);
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const current = resolve('dist', 'OpenClick-' + version + '-firefox-unsigned.xpi');
const d = await launch('firefox', { firefoxXpi: old });
const snapshot = (name) => panel(d, 'es-upgrade-' + name, d.anchor.height);
try {
  console.log('firefox', d.version, '· OpenClick 1.0.0 →', version);
  await d.authorize();
  await choose(d);
  await rate(d, 23);
  await openProfiles(d);
  await press(d, 107, 182);
  key('ctrl+a');
  x('type', '--delay', 25, 'Point23');
  key('Return');
  await delay(400);
  await press(d, 276, 229, 950);
  const filename = await until(
    () => readdirSync(d.downloads).find((f) => /^OpenClick-.*\.json$/.test(f)),
    'exported profile',
  );
  const backup = join(d.downloads, filename);
  const file = JSON.parse(readFileSync(backup, 'utf8'));
  assert.equal(file.schema, 1);
  assert.equal(file.profile.name, 'Point23');
  assert.equal(file.profile.targets[0].spec.kind, 'point');
  assert.equal(file.profile.intervalMs, 1000 / 23);
  await closeExtras(d);
  console.log('✓ exported a fixed point at 23 CPS from 1.0.0');

  await d.call('webExtension.uninstall', { extension: d.extensionId });
  const result = await d.call('webExtension.install', {
    extensionData: { type: 'path', path: current },
  });
  assert.equal(result.extension, d.extensionId);
  await d.navigate(d.main, d.url + '?updated');
  await d.focusMain();
  await d.authorize();
  await upload(d, backup, 1);
  assert.equal(await d.page('lab.state.times.length'), 0);
  console.log('✓ loaded the new unsigned XPI and imported the backup without starting');

  await popup(d);
  await press(d, 360, 29);
  await selectItem(d, 89, 109, 2);
  await press(d, 30, 30);
  await dismiss(d);
  await popup(d);
  snapshot('point');
  await press(d, 284, 451, 300);
  snapshot('confirm');
  key('Tab');
  key('Return');
  await waitClicks(d, 46);
  const { times, a, b } = await d.page('lab.state');
  assert.equal(b, 0);
  assert.equal(a, times.length);
  const cps = (1000 * (times.length - 1)) / (times.at(-1) - times[0]);
  assert(Math.abs(cps - 23) < 3, 'expected 23 ± 3 CPS, got ' + cps);
  console.log('✓ restored the point and measured', cps.toFixed(2), 'CPS in the foreground');
  await dismiss(d);
  const second = await d.create(d.url + '?other', false);
  await d.focus(second);
  x('windowfocus', d.windowId);
  await until(() => d.page('document.hidden && lab.state.hidden>=3'), 'hidden clicks', 9000);
  await popup(d);
  snapshot('stop');
  await press(d, 195, 239);
  const n = await stopped(d);
  await delay(1400);
  assert.equal(await d.page('lab.state.a'), n);
  assert.equal(await d.evaluate(second, 'lab.state.times.length'), 0);
  console.log(
    '✓ Spanish confirmation, hidden actions, remote stop and zero actions in the new tab',
  );
} catch (error) {
  screenshot('firefox-upgrade-failure');
  throw error;
} finally {
  await d.close();
}
