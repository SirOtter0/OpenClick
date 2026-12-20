import { openProfiles, closeExtras, upload } from './transfers.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { launch, screenshot, key, x, delay, until } from './driver.mjs';
import {
  bindings,
  center,
  choose,
  popup,
  press,
  waitClicks,
  stopped,
  dismiss,
  selectItem,
  rate,
  panel,
} from './native.mjs';

const d = await launch(process.argv[2]);
const keys = bindings(d);
const name = async (value) => {
  key('ctrl+a');
  // Typing over selected text can pass even if an empty field loses its caret.
  key('BackSpace');
  x('type', '--delay', 25, value);
  key('Return');
  await delay(320);
};
async function restore() {
  await popup(d);
  await dismiss(d);
  await choose(d);
  await rate(d, 23);
  await openProfiles(d);
  await press(d, 107, 182);
  await name('Pulse23');
  panel(d, 'renamed');
  await press(d, 276, 229, 950);
  screenshot(d.family + '-transfer');
  const file = await until(
    () => fs.readdirSync(d.downloads).find((f) => /^OpenClick-.*\.json$/.test(f)),
    'download',
  );
  const source = path.join(d.downloads, file);
  const data = JSON.parse(fs.readFileSync(source, 'utf8'));
  assert.equal(data.format, 'OpenClick');
  assert.equal(data.profile.name, 'Pulse23');
  assert.equal(data.profile.targets[0].spec.kind, 'point');
  assert.equal(data.profile.intervalMs, 1000 / 23);
  console.log('✓ rename and real JSON download');
  await closeExtras(d);
  await openProfiles(d);
  await press(d, 177, 82);
  await name('Spare');
  panel(d, 'created');
  await dismiss(d);
  x('mousemove', ...(await center(d, 'b')));
  key(keys.toggle);
  await waitClicks(d, 3);
  key('Escape');
  await stopped(d);
  assert.equal(await d.page('lab.state.a'), 0);
  assert((await d.page('lab.state.b')) >= 3);
  console.log('✓ new profile, active choice persisted across popup close');
  await d.page('lab.reset()');
  const future = path.join(d.downloads, 'future.json');
  fs.writeFileSync(future, JSON.stringify({ ...data, schema: 999 }));
  await upload(d, future, 2, /unsupported data version/i);
  assert.equal(await d.page('lab.state.times.length'), 0);
  x('mousemove', ...(await center(d, 'b')));
  key(keys.toggle);
  await waitClicks(d, 3);
  key('Escape');
  await stopped(d);
  assert.equal(
    await d.page('lab.state.a'),
    0,
    'incompatible import must not replace the active choice',
  );
  assert((await d.page('lab.state.b')) >= 3);
  console.log('✓ incompatible JSON version rejected, active profile unchanged');
  await d.page('lab.reset()');
  await upload(d, source, 2);
  assert.equal(await d.page('lab.state.times.length'), 0, 'import must never start a run');
  await popup(d);
  panel(d, 'restored');
  await dismiss(d);
  x('mousemove', ...(await center(d, 'b')));
  key(keys.toggle);
  // Average two seconds of the imported rate, including any missed deadlines.
  await waitClicks(d, 46);
  key('Escape');
  await stopped(d);
  const { a, b, times } = await d.page('lab.state');
  assert(a >= 46 && b === 0, 'restored A rather than B');
  const cps = (1000 * (times.length - 1)) / (times.at(-1) - times[0]);
  assert(Math.abs(cps - 23) < 3, 'expected 23 ± 3 CPS, observed ' + cps);
  console.log(
    '✓ native file import, active profile persisted, speed and point replay',
    cps.toFixed(2),
  );
}
function assertLocale(id, expected, dark) {
  const file = panel(d, id);
  const text = execFileSync('tesseract', [file, 'stdout', '--psm', '6'], { encoding: 'utf8' });
  assert.match(text, expected, 'localized label');
  const background = execFileSync('convert', [
    file,
    '+repage',
    '-crop',
    '1x1+196+8',
    '-depth',
    '8',
    'rgb:-',
  ]);
  assert.equal(background[0] < 80, dark, 'theme persisted');
}
async function locales() {
  await popup(d);
  await press(d, 360, 29);
  await selectItem(d, 89, 109, 2);
  await selectItem(d, 265, 109, 2);
  await press(d, 30, 30);
  panel(d, 'dark-es');
  await dismiss(d);
  await popup(d);
  assertLocale('saved-es', /Tipo de clic|Velocidad de clic|Repetir|Secuencia/i, true);
  await press(d, 360, 30);
  await selectItem(d, 80, 109, 3);
  await selectItem(d, 273, 109, 1);
  await press(d, 33, 30);
  panel(d, 'light-ca');
  await dismiss(d);
  await popup(d);
  assertLocale('saved-ca', /Tipus de clic|Objectiu|Esquerre|Atura/i, false);
  await dismiss(d);
  console.log('✓ settings persisted, Spanish/dark and Catalan/light panels');
}
try {
  console.log(d.version);
  if (process.argv[3] !== 'locales') await restore();
  await locales();
} catch (error) {
  screenshot(d.family + '-profiles-failure');
  throw error;
} finally {
  await d.close();
}
