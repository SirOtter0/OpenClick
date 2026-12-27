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
// The button of the panel in the taskbar has a name like this one too, so the panel is closed.
const name = async () => JSON.stringify((await icon()).name);
/** How long clicks still come after the keys for Stop. */
async function stopped() {
  const from = Date.now();
  await stop();
  let [last, at] = [target.count().clicks, Date.now()];
  while (Date.now() - at < 1500) {
    const now = target.count().clicks;
    if (now !== last) [last, at] = [now, Date.now()];
    await wait(20);
  }
  return at - from;
}
const toggle = () => keys(KEYS.ctrl, KEYS.shift, KEYS.f7);
const stop = () => keys(KEYS.ctrl, KEYS.shift, KEYS.f8);

launch(program);
await until('the panel', panel, 60);
await press('at-pointer');
await ready('primary');
await close();
await wait(1000);
await person('move', AT);
if (how === 'held') {
  const bar = (await windows()).find((one) => one.class === 'Shell_TrayWnd');
  for (const [ms, first] of [
    [3000, 1200],
    [8000, 1200],
    [15000, 1200],
    [15000, 6000],
  ]) {
    await toggle();
    await counts(target, 15);
    const over = hold(bar.process, ms);
    await wait(first);
    tell(`held for ${ms}, Stop after ${first}: the last click came`, await stopped(), 'ms later');
    await over;
    for (const more of [500, 2000, 4000]) {
      await wait(more);
      tell('   the icon:', await name());
    }
    await person('move', AT);
  }
} else {
  for (let time = 0; time < 45; time++) {
    // The click closes the box with the hidden icons, so it opens anew every time.
    await rest();
    await person('move', AT);
    await toggle();
    await counts(target, 10);
    const took = await stopped();
    const last = await name();
    tell(`round ${time}: ${took} ms`, last);
    if (last.includes('Running'))
      for (let i = 0; i < 3; i++) {
        await wait(500);
        tell('   later:', await name());
      }
  }
}
await kill();
process.exit(0);
