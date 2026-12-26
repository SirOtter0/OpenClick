// Several programs in one run, and sequences, with the hand of OpenClick.
// CHECK_TOOLS=<folder of the examples> node several.mjs
import assert from 'node:assert/strict';
import { finish, hand, open, openDesk, person, until, wait } from './stage.mjs';

const BOX = { x: 40, y: 40, w: 800, h: 700 };
const BESIDE = { ...BOX, x: 900 };
const NOTES = { x: 900, y: 40, w: 800, h: 560 };
/** On the button of the game, in a window at `BOX`. */
const AT = { x: 238, y: 330 };
const GAME = '0000000000000000000000a1';
const OTHER = '0000000000000000000000a2';

const desk = await openDesk();
const [game, other] = [await open('chrome'), await open('electron-30')];
let broken = 0;

async function scene(name, body) {
  const from = Date.now();
  try {
    await body();
    console.log(`ok      ${name} (${Date.now() - from} ms)`);
  } catch (error) {
    broken++;
    console.log(`BROKEN  ${name}: ${error.message.replaceAll('\n', ' ')}`);
    console.log(`        ${JSON.stringify(await hand('status'))}`);
    console.log(`        ${JSON.stringify([game.count(), other.count()])}`);
    await hand('stop');
  }
}

async function bind(id, at) {
  const { place, refused, error } = await hand('bind', { id, ...at });
  assert.ok(place?.control, `not found: ${refused ?? error ?? JSON.stringify(place)}`);
  return { id, place, way: 'auto', button: null, intervalMs: null };
}
const click = (targetId, repeat = 1) => ({
  ...{ kind: 'click', targetId, button: null, intervalMs: null, repeat },
});
/** One run. It gives the clicks that each program has counted since then. */
async function start(more) {
  const before = [game.count().clicks, other.count().clicks];
  const { error } = await hand('start', {
    profile: {
      ...{ id: '0000000000000000000000ff', name: 'Check', mode: 'click', unit: 'ms' },
      ...{ intervalMs: 50, button: 'left', limit: { kind: 'infinite' }, delayMs: 0, targets },
      ...{ at: 'targets', sequence: { steps: [], loops: 1 } },
      ...more,
    },
  });
  assert.equal(error, undefined);
  return () => [game.count().clicks - before[0], other.count().clicks - before[1]];
}
const reach = async (phase, why, seconds) => {
  let last;
  const there = async () => {
    last = (await hand('status')).status;
    return last.phase === phase && last.why === why && last;
  };
  return until('', there, seconds).catch(() => {
    throw new Error(`${phase} ${why} did not come: ${last.phase} ${last.why}`);
  });
};
/** What was sent may still be under way. */
const counted = async (since, wanted) => {
  await until('', () => String(since()) === String(wanted), 3).catch(() => {});
  assert.deepEqual(since(), wanted);
};

const targets = [];
await scene('a target in each of two programs', async () => {
  await person('place', { window: game.window, ...BOX });
  await person('place', { window: other.window, ...BESIDE });
  await wait(1000);
  targets.push(await bind(GAME, AT), await bind(OTHER, { ...AT, x: AT.x + BESIDE.x - BOX.x }));
  assert.deepEqual(
    targets.map(({ place }) => place.program.toLowerCase()),
    ['chrome.exe', 'electron.exe'],
  );
  await person('minimize', { window: other.window });
  await person('place', { window: desk.notes, ...NOTES });
  await person('click', { x: NOTES.x + 300, y: NOTES.y + 200 });
});
await scene('both get their clicks in turn, one of them minimized', async () => {
  const pointer = await person('pointer');
  const since = await start({ limit: { kind: 'count', value: 40 } });
  const { stats } = await reach('ended', 'limit');
  // As in the extension, the last loop does not count if a limit ends it.
  assert.deepEqual([stats.actions, stats.loops], [40, 19]);
  await counted(since, [20, 20]);
  assert.deepEqual(await person('pointer'), pointer, 'the pointer moved');
});
await scene('the run waits at the one that has lost its button', async () => {
  const since = await start({ limit: { kind: 'count', value: 60 } });
  await until('some clicks', () => since()[1] >= 5);
  other.order('hide');
  await reach('waiting', 'gone');
  const before = since();
  await wait(1000);
  assert.deepEqual(since(), before, 'it goes on with the other one');
  await reach('running', undefined, 8).catch(async () => {
    console.log('        it was found only after somebody looked');
    await person('place', { window: other.window, ...BESIDE });
  });
  const { stats } = await reach('ended', 'limit', 20);
  assert.equal(stats.actions, 60);
  // One press can be under way when the button goes, and the last one when the run ends.
  await until('', () => since()[1] >= 29, 3).catch(() => {});
  const [first, second] = since();
  assert.ok(first === 30 && second >= 29 && second <= 30, `${first} and ${second} counted`);
  await person('minimize', { window: other.window });
  await person('click', { x: NOTES.x + 300, y: NOTES.y + 200 });
});
await scene('a sequence with a wait and two programs', async () => {
  const from = Date.now();
  const steps = [click(GAME, 3), { kind: 'wait', ms: 500 }, click(OTHER)];
  const since = await start({ mode: 'sequence', sequence: { steps, loops: 2 } });
  const { stats } = await reach('ended', 'done');
  assert.ok(Date.now() - from >= 1000, 'it waits twice');
  assert.deepEqual([stats.actions, stats.loops], [8, 2]);
  await counted(since, [6, 2]);
});
await scene('a sequence without an end', async () => {
  const steps = [click(GAME, 3), click(OTHER)];
  const since = await start({ mode: 'sequence', sequence: { steps, loops: 0 } });
  await until('two loops', () => since()[1] >= 2);
  await hand('stop');
  await reach('ended', 'person');
  await wait(300);
  const [first, second] = since();
  assert.ok(first >= second * 3 && first <= second * 3 + 3, `${first} and ${second} counted`);
});

console.log(broken ? `${broken} BROKEN` : 'every scene passed');
finish(broken ? 1 : 0);
