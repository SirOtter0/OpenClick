// Targets that are not where they were, on a real Windows desktop: OpenClick was closed, the
// program was closed, there are two windows, or the window has another size. The person sees the
// target marked and confirms it, and nothing is clicked before that.
// CHECK_TOOLS=<folder of the examples> node again.mjs <OpenClick.exe> <family>
import assert from 'node:assert/strict';
import {
  AT,
  BOX,
  KEYS,
  NOTES,
  choose,
  close,
  counts,
  end,
  family,
  keys,
  kill,
  menu,
  middle,
  panel,
  press,
  program,
  quiet,
  reads,
  ready,
  rest,
  running,
  say,
  says,
  scene as play,
  thing,
  title,
} from './panel.mjs';
import { hold, launch, open, openDesk, person, picture, until, wait, windows } from './stage.mjs';

const desk = await openDesk();
let target = await open(family, 'first');

const show = (window, box = BOX) => person('place', { window, ...box });
const marks = async () =>
  (await windows()).filter((one) => one.class === 'OpenClickOverlay').map(({ area }) => area);
const inside = ([left, top, right, bottom], { x, y }) =>
  left < x && x < right && top < y && y < bottom;
const areaOf = async (window) => (await windows()).find((one) => one.window === window).area;

/** The person comes back later: OpenClick starts with what it had saved. */
async function restart() {
  await close();
  await until('OpenClick is gone', () => !running().length, 5);
  launch(program);
  await ready('primary');
}
/** OpenClick shows the target and waits. Nothing is clicked meanwhile. */
async function asks(one, turn, aside = { x: 0, y: 0 }) {
  await ready('ok');
  await reads(say('ask.one'));
  await reads(say('ask.one.help', { program: title }));
  if (turn) await reads(turn);
  else assert.equal(await thing('next'), undefined, 'it offers another window');
  const [frame, ...more] = await until('the mark', async () => {
    const all = await marks();
    return all.length && all;
  });
  assert.equal(more.length, 0, 'more than one mark');
  // The middle of the button is not far from where it was chosen, and that of another window is.
  const { x, y } = middle(frame);
  const far = Math.hypot(x - AT.x - aside.x, y - AT.y - aside.y);
  assert.ok(far < 60, `the mark is elsewhere: ${frame}`);
  assert.equal(await person('front'), await panel(), 'the panel is not in front');
  const before = one.count().clicks;
  await wait(700);
  assert.equal(one.count().clicks, before, 'it has clicked before the answer');
}
const gone = () =>
  until('the mark is gone', async () => !(await marks()).length && !(await thing('ok')), 3);
const stop = async () => {
  await press('stop');
  await quiet(target);
};
let other;
async function closeOther() {
  if (!other) return;
  await person('close', { window: other.window });
  await until('the window is closed', async () =>
    (await windows()).every(({ window }) => window !== other.window),
  );
  other = undefined;
}
/** The desk as every scene needs it. */
async function tidy() {
  await kill();
  await closeOther();
  await show(target.window);
  await rest();
  launch(program);
  await ready('settings');
}
const scene = (name, body) => play(name, body, tidy);

await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
await show(target.window);
await show(desk.notes, NOTES);
await rest();

await scene('a target from before is confirmed once', async () => {
  launch(program);
  // Windows prepares WebView2 for a new program, which can take half a minute here.
  await until('the panel', panel, 60);
  await choose();
  await restart();
  // Something else is in front of the game.
  await show(desk.cover, { ...BOX, w: 690 });
  await press('primary');
  await asks(target);
  picture(`${family}-asks`, { x: 0, y: 0, w: 1920, h: 1080 });
  await press('ok');
  await gone();
  await counts(target, 10);
  await stop();
  // From now on it knows the window.
  await press('primary');
  await counts(target, 10);
  await stop();
  await show(desk.cover, { x: 900, y: 640, w: 400, h: 200 });
});
await scene('no window has it, and then the program is open again', async () => {
  await person('close', { window: target.window });
  await until('the window is closed', async () =>
    (await windows()).every(({ window }) => window !== target.window),
  );
  await press('primary');
  await reads(say('lost', { program: title }));
  assert.equal(await thing('ok'), undefined);
  target = await open(family, 'later');
  await show(target.window);
  await press('primary');
  await asks(target);
  await press('ok');
  await counts(target, 10);
  await stop();
});
await scene('a program that has just been opened needs some seconds to answer', async () => {
  const old = target.window;
  await person('close', { window: old });
  await until('the window is closed', async () =>
    (await windows()).every(({ window }) => window !== old),
  );
  target = await open(family, 'slow');
  await show(target.window);
  // A computer that has just been started is that busy.
  const over = hold(target.process, 5500);
  await wait(300);
  await press('primary');
  await asks(target);
  assert.equal(await over, true);
  await press('ok');
  await counts(target, 10);
  await stop();
});
await scene('two windows, and it is the second one', async () => {
  other = await target.more('other');
  // A part of it can be seen. In some programs a window that nobody sees tells nothing.
  const aside = { x: 120, y: 80 };
  await show(other.window, { ...BOX, x: BOX.x + aside.x, y: BOX.y + aside.y });
  await show(target.window);
  await restart();
  // The front one comes first. A program that was just opened can come to the front by itself.
  const both = [
    { ...other, aside },
    { ...target, aside: { x: 0, y: 0 } },
  ];
  const order = (await windows()).map(({ window }) => both.find((one) => one.window === window));
  const [front, behind] = order.filter(Boolean);
  await press('primary');
  await asks(front, 'Window 1 of 2', front.aside);
  await press('next');
  await asks(behind, 'Window 2 of 2', behind.aside);
  await press('ok');
  const { clicks } = front.count();
  await counts(behind, 10);
  await press('stop');
  await quiet(behind);
  assert.equal(front.count().clicks, clicks, 'the wrong window got clicks');
  await closeOther();
});
await scene('the game is minimized, and the panel is in the way', async () => {
  await restart();
  await person('minimize', { window: target.window });
  const window = await panel();
  const [left, top, right, bottom] = await areaOf(window);
  const size = { w: right - left, h: bottom - top };
  const cover = () => person('place', { window, x: AT.x - 150, y: AT.y - 250, ...size });
  await cover();
  await press('primary');
  if (family === 'electron-30') {
    // Its Chromium tells a new OpenClick nothing about a window that nobody can see.
    await reads(say('lost', { program: title }));
    await show(target.window);
    await cover();
    await press('primary');
  }
  await asks(target);
  assert.ok(!inside(await areaOf(window), AT), 'the panel covers the mark');
  assert.equal((await person('state', { window: target.window })).minimized, false);
  await press('ok');
  await counts(target, 10);
  await stop();
});
await scene('Stop ends the question, and closing the panel too', async () => {
  await show(target.window);
  await restart();
  await press('primary');
  await asks(target);
  await rest();
  await keys(KEYS.ctrl, KEYS.shift, KEYS.f8);
  await gone();
  await quiet(target);
  await press('primary');
  await asks(target);
  await close();
  await until('OpenClick is gone', () => !running().length, 5);
  assert.deepEqual(await marks(), []);
  launch(program);
  await ready('primary');
});
await scene('a point in a window with another size', async () => {
  await press('try');
  await asks(target);
  const before = target.count().clicks;
  await press('ok');
  await says(say('try.sent'));
  await until('the click', () => target.count().clicks === before + 1, 3);
  // The other way: from now on it clicks a point.
  await press('another');
  await until('the click on the point', () => target.count().clicks === before + 2, 5);
  await press('primary');
  await counts(target, 10);
  await close();
  await show(target.window, { ...BOX, w: 700, h: 640 });
  await until('it pauses', async () => {
    const { clicks } = target.count();
    await wait(700);
    return target.count().clicks === clicks;
  });
  // The icon cannot ask, so it opens the panel.
  await (await menu()).press('resume');
  await asks(target);
  await press('ok');
  await counts(target, 10);
  await stop();
});
end();
