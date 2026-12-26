// Choosing and clicking on a screen where Windows makes everything bigger.
// CHECK_TOOLS=<folder of the examples> node scale.mjs <OpenClick.exe> <family>
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import {
  AT,
  BOX,
  KEYS,
  NOTES,
  close,
  counts,
  end,
  family,
  folder,
  keys,
  kill,
  panel,
  press,
  program,
  quiet,
  ready,
  rest,
  running,
  saved,
  scene,
  title,
} from './panel.mjs';
import { launch, open, openDesk, person, picture, until, wait, windows } from './stage.mjs';

const desk = await openDesk();
const target = await open(family);
const SCREEN = { x: 0, y: 0, w: 1920, h: 1080 };

async function tidy() {
  await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
  await person('place', { window: target.window, ...BOX });
  await person('place', { window: desk.notes, ...NOTES });
  await rest();
}
/** Windows rounds places that are between two pixels. */
const ROUND = 2;
const inside = (inner, outer) =>
  [outer[0] - inner[0], outer[1] - inner[1], inner[2] - outer[2], inner[3] - outer[3]].every(
    (over) => over <= ROUND,
  );
const near = (one, other, most) => one.every((value, n) => Math.abs(value - other[n]) <= most);
const look = (window) => person('look', { window });
/** The whole panel is on the screen, and these things are in it. */
async function fits(percent, ...ids) {
  const window = await panel();
  const [frame, bar] = await windows().then((all) => [
    all.find((one) => one.window === window).area,
    all.find((one) => one.class === 'Shell_TrayWnd').area,
  ]);
  // Windows adds an edge that nobody sees, except above.
  const [width, height] = [380, 528].map((size) => (size * percent) / 100);
  const edge = Math.floor((frame[2] - frame[0] - width) / 2);
  const seen = [frame[0] + edge, frame[1], frame[2] - edge, frame[3] - edge];
  assert.ok(inside(seen, [0, 0, bar[2], bar[1]]), `the panel is not on the screen: ${seen}`);
  assert.ok(seen[3] - seen[1] > height, `the panel is lower than it should be: ${seen}`);
  for (const id of ids) {
    const { area } = await ready(id);
    console.log(`        ${id} ${area} in ${seen}`);
    assert.ok(inside(area, seen), `${id} is cut off`);
  }
}

for (const percent of [125, 150, 175]) {
  await scene(
    `choosing and clicking at ${percent} %`,
    async () => {
      assert.equal(await person('scale', { percent }), true);
      await wait(1500);
      await tidy();
      await wait(500);
      // Where the page thinks that a real mouse has clicked.
      const { right } = target.count();
      await person('click', { ...AT, right: true });
      await until('a click by hand', () => target.count().right === right + 1, 3);
      const byHand = target.count();
      await rest();

      // Without what the last one has chosen.
      rmSync(folder, { recursive: true, force: true });
      launch(program);
      await until('the panel', panel, 60);
      await ready('pick');
      picture(`${family}-panel-${percent}`, SCREEN);
      await fits(percent, 'settings', 'button', 'pick');

      await press('pick');
      await until('the panel hides', async () => !(await panel()));
      await person('move', AT);
      await until('the label', async () =>
        (await windows()).find((one) => one.title.startsWith(`${title} · Button`)),
      );
      await wait(300);
      picture(`${family}-choose-${percent}`, SCREEN);
      const button = (await look(target.window)).find((one) => one.id === 'cookie').area;
      const all = await windows();
      const page = all.find((one) => one.window === target.window).area;
      // With 175 % the button is longer than the window, and the frame ends with the window.
      const visible = [...button.slice(0, 2), ...[2, 3].map((n) => Math.min(button[n], page[n]))];
      const marks = all.filter((one) => one.class === 'OpenClickOverlay').map(({ area }) => area);
      const around = marks.some((area) => near(area, visible, 12));
      assert.ok(around, `${JSON.stringify(marks)} around ${visible}`);
      await person('click', AT);
      await until('the panel comes back', panel);
      await until('the target is saved', () => saved().includes('"program"'));
      await fits(percent, 'target', 'rate-slider', 'limit', 'primary', 'try');

      await press('primary');
      await counts(target, 10);
      picture(`${family}-running-${percent}`, SCREEN);
      await press('stop');
      await quiet(target);

      // A right click goes to the point, wherever that is.
      await press('button');
      await keys(KEYS.down);
      await keys(KEYS.enter);
      await until('the right button is saved', () => saved().includes('"button":"right"'));
      await press('primary');
      await until('right clicks', () => target.count().right > byHand.right + 5);
      await press('stop');
      const { x, y } = target.count();
      assert.ok(near([x, y], [byHand.x, byHand.y], 1), `${x},${y} not ${byHand.x},${byHand.y}`);
      await close();
      await until('OpenClick is gone', () => !running().length, 5);
    },
    kill,
  );
}
end();
