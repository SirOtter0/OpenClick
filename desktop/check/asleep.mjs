// Edge puts pages to sleep that nobody can see. With its own policy it does so after thirty
// seconds instead of many minutes, so this shows quickly in which windows clicks would be lost.
// CHECK_TOOLS=<folder of the examples> node asleep.mjs <OpenClick.exe> edge
import assert from 'node:assert/strict';
import {
  BOX,
  KEYS,
  NOTES,
  choose,
  close,
  end,
  family,
  keys,
  kill,
  panel,
  press,
  program,
  quiet,
  rest,
  running,
  scene,
  thing,
} from './panel.mjs';
import { launch, open, openDesk, person, picture, shell, until, wait } from './stage.mjs';

shell(`$key = 'HKLM:/SOFTWARE/Policies/Microsoft/Edge'
  $null = New-Item $key -Force
  Set-ItemProperty $key SleepingTabsEnabled 1 -Type DWord
  Set-ItemProperty $key SleepingTabsTimeout 30 -Type DWord`);
const desk = await openDesk();
const target = await open(family);
const show = async () => {
  await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
  await person('place', { window: target.window, ...BOX });
  await person('place', { window: desk.notes, ...NOTES });
  await rest();
};
await show();
launch(program);
await until('the panel', panel, 60);
await choose();

const WAYS = {
  'nothing covers it': async () => {},
  'a window covers it': () => person('place', { window: desk.cover, x: 20, y: 20, w: 860, h: 760 }),
  'a strip on the right stays in sight': () =>
    person('place', { window: desk.cover, x: 20, y: 20, w: 760, h: 760 }),
  'a strip below stays in sight': () =>
    person('place', { window: desk.cover, x: 20, y: 20, w: 860, h: 660 }),
  'a window covers the whole screen': () =>
    person('place', { window: desk.cover, x: 0, y: 0, w: 1920, h: 1032 }),
};
for (const [name, cover] of Object.entries(WAYS))
  await scene(
    `Edge sleeps after thirty seconds, and ${name}`,
    async () => {
      if (!(await panel())) {
        const second = launch(program);
        if (running().length > 1) await second;
        await until('the panel', panel);
      }
      const before = target.count().clicks;
      await press('primary');
      await until('five clicks', async () => {
        // After a restart it asks whether this is the right one.
        if (await thing('ok')) await press('ok');
        return target.count().clicks >= before + 5;
      });
      await close();
      await cover();
      const from = Date.now();
      let last = target.count().clicks;
      let least = Infinity;
      for (let part = 1; part <= 9; part++) {
        await wait(from + part * 10_000 - Date.now());
        const { clicks, visibility } = target.count();
        console.log(`        ${part * 10} s: ${clicks - last} clicks, the page is ${visibility}`);
        least = Math.min(least, clicks - last);
        last = clicks;
      }
      picture(`asleep-${name.replaceAll(' ', '-')}`, { x: 0, y: 0, w: 1920, h: 1080 });
      await show();
      await wait(3000);
      console.log(`        in sight again: ${target.count().clicks - last} clicks in 3 s`);
      await keys(KEYS.ctrl, KEYS.shift, KEYS.f8);
      await quiet(target);
      assert.ok(least > 80, `only ${least} clicks in ten seconds`);
    },
    async () => {
      await kill();
      await show();
      launch(program);
      await until('the panel', panel, 60);
    },
  );
end();
