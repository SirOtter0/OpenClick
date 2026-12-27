// Temporary: does the icon next to the clock still say "Running" after a stop?
// node icon.mjs <OpenClick.exe or package> <family> <held|often>
import {
  AT,
  BOX,
  KEYS,
  NOTES,
  close,
  counts,
  family,
  icon,
  keys,
  kill,
  panel,
  press,
  program,
  quiet,
  ready,
  rest,
} from '../../desktop/check/panel.mjs';
import {
  hold,
  launch,
  open,
  openDesk,
  person,
  until,
  wait,
  windows,
} from '../../desktop/check/stage.mjs';

const how = process.argv[4];
const desk = await openDesk();
const target = await open(family);
await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
await person('place', { window: target.window, ...BOX });
await person('place', { window: desk.notes, ...NOTES });
await rest();
const start = Date.now();
const tell = (...words) => console.log(`PROBE ${String(Date.now() - start).padStart(6)}`, ...words);
const name = async () => JSON.stringify((await icon()).name);
const toggle = () => keys(KEYS.ctrl, KEYS.shift, KEYS.f7);
const stop = () => keys(KEYS.ctrl, KEYS.shift, KEYS.f8);

launch(program);
await until('the panel', panel, 60);
await press('at-pointer');
await ready('primary');
if (how === 'held') {
  const bar = (await windows()).find((one) => one.class === 'Shell_TrayWnd');
  for (const ms of [2000, 6000, 12000]) {
    await rest();
    await person('move', AT);
    await toggle();
    await counts(target, 15);
    tell(`before, ${ms}:`, await name());
    await person('move', AT);
    const over = hold(bar.process, ms);
    await wait(300);
    const from = Date.now();
    await stop();
    await quiet(target);
    tell('stopped after', Date.now() - from);
    await over;
    for (const more of [500, 1500, 3000, 5000]) {
      await wait(more);
      tell(`after ${ms}:`, await name());
    }
  }
} else {
  for (let time = 0; time < 12; time++) {
    await rest();
    await person('move', AT);
    await toggle();
    await counts(target, 10);
    await press('stop');
    await ready('primary');
    await quiet(target);
    if (time % 3 === 2) {
      await close();
      await wait(1500);
    }
    let last = await name();
    tell(`round ${time}:`, last);
    if (last.includes('Running'))
      for (let i = 0; i < 5; i++) {
        await wait(2000);
        tell('   later:', await name());
      }
    if (time % 3 === 2) {
      launch(program);
      await until('the panel', panel, 60);
      await ready('primary');
    }
  }
}
await kill();
process.exit(0);
