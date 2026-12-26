// Edge puts pages to sleep that nobody can see, also behind other windows. With its own policy it
// does so after thirty seconds instead of many minutes. The clicks would pile up meanwhile and
// arrive all at once, so OpenClick waits until a part of the page is in sight.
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
  say,
  says,
  scene as play,
  thing,
} from './panel.mjs';
import { launch, open, openDesk, person, shell, until, wait } from './stage.mjs';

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
const scene = (name, body) =>
  play(name, body, async () => {
    await kill();
    await show();
    launch(program);
    await until('the panel', panel, 60);
  });
/** The person starts it, closes the panel and works in a window that lies over the game. */
async function begin(over) {
  if (!(await panel())) assert.equal(await launch(program), 0);
  await until('the panel', panel);
  const before = target.count().clicks;
  await press('primary');
  await until('five clicks', async () => {
    // After a broken scene it asks whether this is the right one.
    if (await thing('ok')) await press('ok');
    return target.count().clicks >= before + 5;
  });
  await close();
  await person('place', { window: desk.cover, ...over });
}
async function stop() {
  await keys(KEYS.ctrl, KEYS.shift, KEYS.f8);
  await quiet(target);
}

await show();
launch(program);
await until('the panel', panel, 60);
await choose();

const COVERS = {
  'a window covers it': { x: 20, y: 20, w: 860, h: 760 },
  'a window covers the whole screen': { x: 0, y: 0, w: 1920, h: 1032 },
};
for (const [name, box] of Object.entries(COVERS))
  await scene(`it waits while ${name}`, async () => {
    await begin(box);
    await wait(3000);
    const { clicks } = target.count();
    await until('Edge puts it to sleep', () => target.count().visibility === 'asleep', 60);
    await wait(5000);
    assert.equal(target.count().clicks, clicks, 'it goes on');
    assert.equal(await launch(program), 0);
    await says(say('wait.edge'));
    await close();
    const from = Date.now();
    await show();
    await until('the clicks go on', () => target.count().clicks >= clicks + 20);
    const most = ((Date.now() - from) / 1000) * 10 + 5;
    const came = target.count().clicks - clicks;
    assert.ok(came <= most, `${came} clicks came at once`);
    await stop();
  });

const STRIPS = {
  'a strip on the right stays in sight': { x: 20, y: 20, w: 760, h: 760 },
  'a strip below stays in sight': { x: 20, y: 20, w: 860, h: 660 },
};
for (const [name, box] of Object.entries(STRIPS))
  await scene(`every click arrives while ${name}`, async () => {
    await begin(box);
    const from = Date.now();
    let last = target.count().clicks;
    for (let part = 1; part <= 6; part++) {
      await wait(from + part * 10_000 - Date.now());
      const { clicks, visibility } = target.count();
      assert.equal(visibility, 'visible');
      assert.ok(Math.abs(clicks - last - 100) <= 3, `${clicks - last} clicks in ten seconds`);
      last = clicks;
    }
    await stop();
  });
end();
