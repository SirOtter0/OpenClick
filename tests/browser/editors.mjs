import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { launch, screenshot, key, x, until, delay } from './driver.mjs';
import {
  addElement,
  bindings,
  center,
  choose,
  clickStep,
  dismiss,
  hud,
  panel,
  popup,
  press,
  selectItem,
  setField,
  stopped,
  waitClicks,
} from './native.mjs';
import { openProfiles } from './transfers.mjs';

const d = await launch(process.argv[2]);
const keys = bindings(d);
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const state = () => d.page('lab.state');
const clear = () => d.page('lab.reset()');
function read(id, region) {
  const file = panel(d, 'editors-' + id);
  const crop = region ? ['-crop', region, '+repage'] : [];
  const input = execFileSync('convert', [
    file,
    '+repage',
    ...crop,
    '-resize',
    region ? '300%' : '200%',
    'png:-',
  ]);
  return execFileSync('tesseract', ['stdin', 'stdout', '--psm', region ? '7' : '6'], {
    input,
    encoding: 'utf8',
  });
}
function actionCount(id) {
  // With the full stats panel, OCR can confuse Geist's zero with letters.
  // Read only the numeric Actions cell and verify it both before and after.
  const file = panel(d, 'editors-' + id);
  const digits = (region, mode, threshold = '75%') => {
    const input = execFileSync('convert', [
      file,
      '+repage',
      '-crop',
      region,
      '+repage',
      '-resize',
      '550%',
      '-threshold',
      threshold,
      'png:-',
    ]);
    return execFileSync(
      'tesseract',
      ['stdin', 'stdout', '--psm', mode, '-c', 'tessedit_char_whitelist=0123456789'],
      { input, encoding: 'utf8' },
    ).trim();
  };
  // Older Chromium uses a wider, non-overlay scrollbar.
  return (
    digits('48x27+316+198', '7') ||
    digits('22x23+346+200', '8') ||
    digits('22x26+335+195', '7', '60%') ||
    digits('22x23+333+195', '8', '60%')
  );
}
async function confirm(id) {
  // The dialog puts keyboard focus on Cancel. Tab accepts the explicit action.
  panel(d, 'editors-' + id);
  key('Tab');
  key('Return');
  await delay(350);
}

async function settings() {
  await choose(d);
  await popup(d);
  await press(d, 337, 139);
  await setField(d, 194, 183, 125);
  await press(d, 293, 137);
  await selectItem(d, 279, 320, 1);
  await setField(d, 258, 330, 32);
  await press(d, 361, 30);
  await setField(d, 93, 222, 800);
  await press(d, 135, 401);
  const help = read('help');
  assert(help.includes('v' + version), help);
  await press(d, 31, 29);
  await press(d, 131, 361);
  const shortcuts = read('shortcuts');
  assert.match(shortcuts, /Esc/i);
  assert.match(shortcuts, /Shift/i);
  await dismiss(d);
  await popup(d);
  panel(d, 'editors-delay');
  await dismiss(d);
  const before = await d.page('performance.now()');
  key(keys.toggle);
  await until(() => hud(d), 'running indicator');
  await delay(250);
  assert.equal((await state()).a, 0, 'no action during delay');
  await waitClicks(d, 5);
  key(keys.toggle);
  await delay(180);
  const first = await state();
  assert(first.times[0] - before >= 790, 'initial delay');
  const rate = (1000 * (first.times.length - 1)) / (first.times.at(-1) - first.times[0]);
  assert(Math.abs(rate - 8) < 1, '125 ms converts to 8 CPS');
  assert(first.a >= 5 && first.a < 32 && !first.b);
  await popup(d);
  await press(d, 189, 543);
  const stats = read('stats');
  assert.match(read('stats-header', '205x38+52+10'), /Statistics/i);
  assert.match(stats, /Paused/i);
  assert.equal(actionCount('before-count'), String(first.a));
  // Keyboard activation also checks the scrollable statistics panel.
  key('Tab');
  key('Tab');
  // Firefox also gives the scrollable container its own keyboard stop.
  if (d.ff) key('Tab');
  await delay(150);
  panel(d, 'editors-reset-focus');
  key('Return');
  await delay(400);
  x('mousemove', d.anchor.left + 180, d.anchor.top + 315, 'click', '--repeat', 5, '4');
  await delay(160);
  assert.equal(actionCount('cleared'), '0');
  assert.equal((await state()).a, first.a, 'pause while checking statistics');
  await dismiss(d);
  key(keys.toggle);
  await waitClicks(d, 32, 6500);
  assert.equal(await stopped(d), 32, 'reset must preserve count limit');
  assert.equal((await state()).b, 0);
  console.log('✓ help and shortcuts, 125 ms to 8 CPS, initial delay, paused reset, exact 32');
}

async function copies() {
  await clear();
  await openProfiles(d);
  await press(d, 273, 185);
  key('ctrl+a');
  x('type', '--delay', 22, 'Backup');
  key('Return');
  await delay(400);
  const list = read('duplicate');
  assert.match(list, /Backup/i);
  await dismiss(d);
  x('mousemove', ...(await center(d, 'b')));
  key(keys.toggle);
  await waitClicks(d, 3);
  key('Escape');
  await stopped(d);
  assert.equal((await state()).b, 0, 'duplicate retained fixed A');
  await clear();
  await openProfiles(d);
  await press(d, 95, 315);
  await confirm('restore-confirm');
  await dismiss(d);
  x('mousemove', ...(await center(d, 'b')));
  key(keys.toggle);
  await waitClicks(d, 3);
  key('Escape');
  await stopped(d);
  const restored = await state();
  assert(!restored.a && restored.b >= 3, 'reset copy now follows B');
  await clear();
  await openProfiles(d);
  await press(d, 282, 315);
  await confirm('delete-confirm');
  const original = read('original');
  assert.doesNotMatch(original, /Backup/i);
  await dismiss(d);
  x('mousemove', ...(await center(d, 'b')));
  key(keys.toggle);
  await waitClicks(d, 3);
  key('Escape');
  await stopped(d);
  assert.equal((await state()).b, 0, 'original unchanged after removal');
  console.log('✓ duplicate, restore defaults on copy, delete and preserve original');
}

async function ordering() {
  await clear();
  if (process.argv[3] === 'ordering') await choose(d);
  else {
    // Restore the compact single-limit layout before the shared picker path.
    await popup(d);
    await press(d, 361, 30);
    await setField(d, 93, 222, 0);
    await dismiss(d);
  }
  await addElement(d);
  await popup(d);
  await press(d, 355, 399);
  await press(d, 321, 199);
  panel(d, 'editors-reordered');
  await dismiss(d);
  key(keys.toggle);
  await waitClicks(d, 5);
  key('Escape');
  await stopped(d);
  assert.equal((await state()).order.slice(0, 5).join(''), 'babab');
  await clear();
  await popup(d);
  await press(d, 198, 79);
  await clickStep(d, 0);
  await clickStep(d, 1);
  await press(d, 322, 235);
  panel(d, 'editors-moved-step');
  await dismiss(d);
  key(keys.toggle);
  await waitClicks(d, 2);
  assert.equal(await stopped(d), 2);
  assert.equal((await state()).order.join(''), 'ab');
  await clear();
  await popup(d);
  await press(d, 352, 294);
  panel(d, 'editors-deleted-step');
  await dismiss(d);
  key(keys.toggle);
  await waitClicks(d, 1);
  assert.equal(await stopped(d), 1);
  assert.equal((await state()).order.join(''), 'a');
  console.log('✓ reordered live targets, shifted and deleted click steps with exact replay');
}
try {
  console.log(d.version);
  await d.authorize();
  if (process.argv[3] !== 'ordering') {
    await settings();
    await copies();
  }
  await ordering();
} catch (error) {
  screenshot(d.family + '-editors-failure');
  throw error;
} finally {
  await d.close();
}
