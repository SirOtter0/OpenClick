// The clicks follow the pointer: the whole program on a real Windows desktop, turned on and off in
// the panel and with the keys.
// CHECK_TOOLS=<folder of the examples> node pointer.mjs <OpenClick.exe> <family>
import assert from 'node:assert/strict';
import {
  AT,
  BOX,
  KEYS,
  NOTES,
  close,
  counts,
  end,
  family,
  icon,
  keys,
  kill,
  menu,
  panel,
  press,
  program,
  quiet,
  reads,
  ready,
  rest,
  running,
  saved,
  say,
  says,
  scene as play,
  thing,
} from './panel.mjs';
import { hold, launch, open, openDesk, person, picture, until, wait, windows } from './stage.mjs';

const desk = await openDesk();
const target = await open(family);
const clicks = () => target.count().clicks;
const toggle = () => keys(KEYS.ctrl, KEYS.shift, KEYS.f7);
const stop = () => keys(KEYS.ctrl, KEYS.shift, KEYS.f8);
const seen = (name) => picture(`${family}-${name}`, { x: 700, y: 150, w: 520, h: 760 });
/** The pointer rests on the button of the game, as somebody leaves it. */
const there = async () => assert.deepEqual(await person('pointer'), [AT.x, AT.y]);
const scene = (name, body) =>
  play(name, body, async () => {
    await kill();
    launch(program);
    await press('at-pointer');
    await ready('primary');
  });

await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
await person('place', { window: target.window, ...BOX });
await person('place', { window: desk.notes, ...NOTES });
await rest();

await scene('with the pointer there is nothing to choose', async () => {
  launch(program);
  await until('the panel', panel, 60);
  await ready('pick');
  await press('at-pointer');
  await ready('primary');
  for (const id of ['pick', 'target', 'try']) assert.equal(await thing(id), undefined, id);
  await reads(say('keys.toggles'));
  seen('pointer');
});
await scene('Start in the panel clicks nothing before the pointer is there', async () => {
  const before = clicks();
  await press('primary');
  // The pointer is on the place of Start, where Stop is now.
  await says(say('wait.away'));
  await wait(1500);
  await ready('stop');
  assert.equal(clicks(), before, 'something was clicked on the way');
  seen('pointer-waiting');
  await person('move', AT);
  await counts(target, 20);
  await says(say('keys.off'));
  await there();
  seen('pointer-running');
});
await scene('the keys turn it off and on', async () => {
  await toggle();
  await quiet(target);
  await toggle();
  await counts(target, 10);
  await stop();
  await quiet(target);
  await there();
});
await scene('Stop in the panel ends it', async () => {
  await toggle();
  await counts(target, 10);
  await press('stop');
  await ready('primary');
  await quiet(target);
});
await scene('it waits next to the clock for its keys', async () => {
  await close();
  await wait(1500);
  assert.equal(running().length, 1, 'closing the panel has ended it');
  const { name } = await icon();
  console.log(`        ${JSON.stringify(name)}`);
  assert.ok(name.includes(say('waits.keys', { keys: 'Ctrl + Shift + F7' })), name);
  await rest();
  await person('move', AT);
  const before = clicks();
  await wait(500);
  assert.equal(clicks(), before, 'it has started alone');
  for (let time = 0; time < 2; time++) {
    await toggle();
    await counts(target, 10);
    await toggle();
    await quiet(target);
  }
  assert.equal(await panel(), undefined, 'the panel came back');
  await there();
});
await scene('Stop works while the taskbar hangs', async () => {
  const bar = (await windows()).find((one) => one.class === 'Shell_TrayWnd');
  await toggle();
  await counts(target, 10);
  // The icon gets the new count every second, and Windows waits for the taskbar then.
  const over = hold(bar.process, 8000);
  await wait(2500);
  await stop();
  await quiet(target);
  await over;
  const idle = say('waits.keys', { keys: 'Ctrl + Shift + F7' });
  await until('the icon tells it afterwards', async () => (await icon()).name.includes(idle));
});
await scene('Exit in the menu of the icon ends the program', async () => {
  await (await menu()).press('exit');
  await until('OpenClick is gone', () => !running().length, 5);
});
await scene('it still follows the pointer the next time', async () => {
  assert.ok(saved().includes('"at":"pointer"'), saved());
  launch(program);
  await ready('primary');
  assert.equal(await thing('pick'), undefined);
  await rest();
  await person('move', AT);
  await toggle();
  await counts(target, 10);
  await toggle();
  await quiet(target);
});
await scene('without its keys nothing could start it, so closing ends the program', async () => {
  await press('shortcut');
  await press('no-keys');
  await until('the keys are gone', () => JSON.parse(saved()).keys.toggle === null);
  await reads(say('pointer.help'));
  await close();
  await until('OpenClick is gone', () => !running().length, 5);
});
end();
