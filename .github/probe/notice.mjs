// Temporary: how often a click on a notice of the store package opens the panel, and what happens
// when it does not.
import { resolve } from 'node:path';
import { add, found } from '../../desktop/check/package.mjs';
import * as p from '../../desktop/check/panel.mjs';
import * as s from '../../desktop/check/stage.mjs';

const { person, until, wait } = s;
const desk = await s.openDesk();
const target = await s.open('edge');
await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
await person('place', { window: target.window, ...p.BOX });
await person('place', { window: desk.notes, ...p.NOTES });
await p.rest();
if (!found()) add(resolve(process.argv[2]));
s.launch(p.program);
await until('the panel', p.panel, 60);
await p.ready('pick');
await p.choose();
await p.press('primary');
await p.counts(target, 10);
await p.close();
await p.told();
s.launch(p.program);
await p.ready('stop');
const quieter = (one) => one.id === 'DoNotDisturbButton';
const parts = await p.notices('the button that keeps notices away', quieter);
if (parts.some((one) => one.name === 'Do not disturb is on'))
  await person('click', p.middle(parts.find(quieter).area));
await p.keys(p.KEYS.escape);
const there = { x: 1740, y: 960 };
const seen = async () => {
  const window = await person('under', there);
  const all = await p.look(window);
  return { window, all, text: all.find((one) => one.name?.includes(p.say('wait.edge'))) };
};
let bad = 0;
for (let round = 1; round <= 12; round++) {
  const from = Date.now();
  const at = () => Date.now() - from;
  try {
    if (!(await p.thing('stop'))) await p.press('primary');
    await p.counts(target, 5);
    await p.close();
    await person('minimize', { window: target.window });
    const first = await until(
      'the notice',
      async () => {
        const now = await seen();
        return now.text && now;
      },
      25,
    );
    const found = at();
    if (!first.text) console.log(`round ${round}: it was gone when it was looked at twice`);
    const area = first.text?.area;
    const place = p.middle(area);
    await person('click', place);
    const clicked = at();
    const again = (await seen()).text?.area;
    const opened = await until('the panel', p.panel, 8).catch(() => null);
    console.log(
      `round ${round}: ${opened ? 'opened' : 'NOT OPENED'}; seen ${found} ms, clicked ${clicked} ms, ` +
        `area ${area}, then ${again}, window ${first.window}, end ${at()} ms`,
    );
    if (!opened) {
      bad++;
      await wait(300);
      const late = await seen();
      console.log(`  now under: ${late.window}, notice ${late.text?.area}`);
      for (const one of late.all.slice(0, 12))
        console.log(`  ${JSON.stringify(one).slice(0, 300)}`);
      console.log(`  processes ${JSON.stringify(p.running())}`);
      s.picture(`notice-${round}`, { x: 0, y: 0, w: 1920, h: 1080 });
      const list = await p
        .notices('the list', (one) => one.id === 'NotificationCenterGrid')
        .catch((error) => [{ name: error.message }]);
      for (const one of list)
        if (one.name) console.log(`  list: ${JSON.stringify(one).slice(0, 200)}`);
      await p.keys(p.KEYS.escape);
      s.launch(p.program);
      await until('the panel', p.panel, 20);
    }
  } catch (error) {
    bad++;
    console.log(`round ${round}: ${error.message}`);
    s.picture(`error-${round}`, { x: 0, y: 0, w: 1920, h: 1080 });
    s.launch(p.program);
    await until('the panel', p.panel, 20).catch(() => {});
  }
  await person('place', { window: target.window, ...p.BOX });
  await wait(500);
}
console.log(`${bad} of 12 did not open it`);
s.finish(0);
