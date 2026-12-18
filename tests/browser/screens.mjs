import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { launch, screenshot, x, key, until, delay } from './driver.mjs';
import {
  choose,
  popup,
  panel,
  press,
  selectItem,
  dismiss,
  rate,
  waitClicks,
  stopped,
  clickStep,
  addElement,
  mouse,
  center,
  hud,
  toolbar,
} from './native.mjs';

// Capture pixels from the real action and fixture, with no compositing.
const d = await launch(process.argv[2]);
const prefix = 'artifacts/' + d.family + '-store-';
const moveAside = () => x('mousemove', 43, 552);
async function capture(name) {
  moveAside();
  await delay(240);
  const [left, top, width] = await d.page('[screenX,screenY+outerHeight-800,outerWidth]');
  assert.equal(width, 1280);
  assert(left >= 0 && top >= 0);
  const file = prefix + name + '.png';
  execFileSync('import', [
    '-window',
    'root',
    '-crop',
    '1280x800+' + left + '+' + top,
    '-depth',
    '8',
    'PNG24:' + file,
  ]);
  assert.equal(
    execFileSync('identify', ['-format', '%wx%h', file], { encoding: 'utf8' }),
    '1280x800',
  );
  console.log('✓', file);
}
async function locale(language, theme, name) {
  await press(d, 360, 29);
  await selectItem(d, 89, 109, language);
  await selectItem(d, 266, 109, theme);
  await press(d, 33, 30);
  moveAside();
  await delay(160);
  panel(d, 'panel-' + name, d.anchor.height ?? 552);
}
try {
  x('windowsize', d.windowId, 1280, 880);
  await delay(550);
  await d.authorize();
  await choose(d);
  await rate(d, 25);
  // Let the testing browser finish collapsing its transient toolbar hint.
  if (!d.ff) await delay(20000);
  await popup(d);
  moveAside();
  await delay(120);
  panel(d, 'panel-en', d.anchor.height ?? 552);
  await press(d, 111, 450);
  await waitClicks(d, 45);
  await capture('clicker');
  await press(d, 338, 452);
  await stopped(d);
  await locale(2, 2, 'es');
  await capture('dark-es');
  await locale(3, 1, 'ca');
  await capture('light-ca');
  await locale(1, 1, 'en');
  await dismiss(d);
  await addElement(d);
  await popup(d);
  await press(d, 194, 81);
  await clickStep(d, 0, 2);
  await press(d, 270, 178);
  key('ctrl+a');
  x('type', '350');
  key('Return');
  await delay(240);
  await clickStep(d, 1);
  await selectItem(d, 80, 130, 1);
  await capture('sequence');
  await press(d, 316, 78);
  await press(d, 181, 347);
  await until(() => hud(d), 'recording');
  mouse(...(await center(d)));
  await delay(430);
  mouse(...(await center(d, 'b')));
  assert.equal(await d.page('lab.state.trusted'), 2);
  await capture('recording');
  await toolbar(d, 42);
  await stopped(d);
  await popup(d);
  await capture('macro');
  await dismiss(d);
} catch (error) {
  screenshot(d.family + '-screens-failure');
  throw error;
} finally {
  await d.close();
}
