import { expect, test } from 'vitest';
import saved from '../../shared/library.json';
import words from '../../shared/words.json';
import {
  along,
  bare,
  clock,
  complete,
  done,
  faceOf,
  intervalOf,
  lineOf,
  markOf,
  nameOf,
  newProfile,
  newTarget,
  nudge,
  paced,
  quickest,
  rateOf,
  ready,
  scales,
  stateOf,
  strictest,
  used,
} from '../src/model';
import type { Library, Report } from '../src/model';

const library = saved as Library;
const [game, two] = library.profiles as [Library['profiles'][0], Library['profiles'][0]];
const [cookie] = game.targets as [Library['profiles'][0]['targets'][0]];
const [far] = two.targets as [typeof cookie];
const keys = (value: object) => Object.keys(value).sort();

/** What Rust sends about a run. */
const report = (phase: Report['phase'], why?: string): Report =>
  ({
    phase,
    ...(why && { why }),
    stats: {
      state: phase === 'ended' ? 'IDLE' : phase === 'paused' ? 'PAUSED' : 'RUNNING',
      awaiting: phase === 'waiting',
      actions: 3,
    },
  }) as Report;

test('new targets and profiles look like the saved ones', () => {
  expect(keys(newTarget('a'.repeat(24), cookie.place))).toEqual(keys(cookie));
  const profile = newProfile('Granja');
  expect(keys(profile)).toEqual(keys(game));
  expect(keys(profile.sequence)).toEqual(keys(game.sequence));
  expect(profile).toMatchObject({ name: 'Granja', mode: 'click', intervalMs: 100, targets: [] });
  expect(profile.id).toMatch(/^[0-9a-f]{24}$/);
});

test('a double click starts slow enough for every program to tell it apart', () => {
  expect(paced('double', 100)).toBe(1000);
  expect(paced('double', 1200)).toBe(1200);
  expect(paced('left', 100)).toBe(100);
});

test('the speed is written in clicks a second or in seconds', () => {
  expect(rateOf('cps', 100)).toBe(10);
  expect(rateOf('ms', 100)).toBe(0.1);
  expect(rateOf('cps', 142.85714285714286)).toBe(7);
  expect(rateOf('ms', 142.85714285714286)).toBe(0.142857);
  expect(intervalOf('cps', 40)).toBe(25);
  expect(intervalOf('ms', 0.07)).toBe(70);
  expect(intervalOf('ms', 86400)).toBe(86400000);
  for (const wrong of [0, 101, Number.NaN]) expect(() => intervalOf('cps', wrong)).toThrow();
  expect(() => intervalOf('ms', 0.009)).toThrow();
});

test('the speed moves along marks that are easy to say', () => {
  const { cps, ms } = scales;
  expect([cps[0], cps.at(-1), ms[0], ms.at(-1)]).toEqual([1, 100, 0.01, 600]);
  for (const marks of [cps, ms]) {
    expect(marks).toEqual([...marks].sort((a, b) => a - b));
    expect(marks.map((mark) => markOf(marks, mark))).toEqual(marks.map((_, at) => at));
  }
  // Any other speed is at the nearest one.
  expect([0.2, 9.4, 13].map((value) => cps[markOf(cps, value)])).toEqual([1, 10, 12]);
  // One step from there goes to the next mark, and the ends stay where they are.
  expect([along(cps, 10, 1), along(cps, 10, -1)]).toEqual([12, 8]);
  expect([along(cps, 11, 1), along(cps, 11, -1)]).toEqual([12, 10]);
  expect([along(cps, 100, 1), along(cps, 0.5, -1), along(cps, 0.5, 1)]).toEqual([100, 1, 1]);
});

test('a number changes by one of its first digit', () => {
  expect([nudge(1, 1), nudge(9, 1), nudge(10, 1), nudge(100, 1)]).toEqual([2, 10, 20, 200]);
  expect([nudge(100, -1), nudge(200, -1), nudge(20, -1), nudge(10, -1)]).toEqual([90, 100, 10, 9]);
  expect([nudge(150, 1), nudge(150, -1), nudge(12.5, -1)]).toEqual([200, 100, 10]);
  expect([nudge(0.5, 1), nudge(0.5, -1), nudge(1, -1), nudge(0.7, 1)]).toEqual([
    0.6, 0.4, 0.9, 0.8,
  ]);
  expect([nudge(0, 1), nudge(0, -1)]).toEqual([1, 0]);
  // Whole seconds, if nobody asks for less.
  expect([nudge(1, -1, 1), nudge(0.5, 1, 1), nudge(2.5, -1, 1), nudge(100, -1, 1)]).toEqual([
    ...[0, 1, 2, 90],
  ]);
});

test('time is written like on a clock', () => {
  expect([0, 999, 9000, 128400, 3728000].map(clock)).toEqual([
    ...['0:00', '0:00', '0:09', '2:08', '1:02:08'],
  ]);
  expect(clock(7 * 86400000)).toBe('168:00:00');
});

test('the only target counts with what it has of its own', () => {
  const own = { ...cookie, button: 'right', intervalMs: 250 } as const;
  const base = { button: 'left', intervalMs: 100 };
  expect(done({ ...game, targets: [] })).toEqual(base);
  expect(done({ ...game, targets: [cookie] })).toEqual(base);
  expect(done({ ...game, targets: [own] })).toEqual({ button: 'right', intervalMs: 250 });
  // With several of them each one has its own, and the profile speaks for the others.
  expect(done({ ...game, targets: [own, far] })).toEqual(base);
  // It waits while the clicks go where the pointer is.
  expect(done({ ...game, at: 'pointer', targets: [own] })).toEqual(base);
});

test('only what a sequence clicks counts', () => {
  const profile = { ...structuredClone(two), targets: [cookie, far] };
  expect(used({ ...profile, mode: 'click' })).toEqual([cookie, far]);
  expect(used({ ...profile, mode: 'sequence' })).toEqual([far]);
  // A step without a target clicks the first one.
  const step = {
    kind: 'click',
    targetId: null,
    button: null,
    intervalMs: null,
    repeat: 1,
  } as const;
  const steps = { steps: [step], loops: 1 };
  expect(used({ ...profile, mode: 'sequence', sequence: steps })).toEqual([cookie]);
  for (const mode of ['click', 'sequence'] as const)
    expect(used({ ...profile, mode, at: 'pointer' })).toEqual([]);
});

test('the shortest time between two clicks of a run', () => {
  const step = {
    kind: 'click',
    targetId: null,
    button: null,
    intervalMs: null,
    repeat: 1,
  } as const;
  const own = { ...cookie, intervalMs: 20 };
  const steps = [{ ...step }, { ...step, intervalMs: 5 }, { kind: 'wait', ms: 1 } as const];
  const profile = {
    ...game,
    targets: [own, { ...far, intervalMs: 40 }],
    sequence: { steps, loops: 1 },
  };
  expect(quickest(profile)).toBe(20);
  expect(quickest({ ...profile, at: 'pointer' })).toBe(100);
  expect(quickest({ ...profile, targets: [] })).toBe(100);
  expect(quickest({ ...profile, mode: 'sequence' })).toBe(5);
  const one = { steps: [{ ...step }], loops: 1 };
  expect(quickest({ ...profile, mode: 'sequence', sequence: one })).toBe(20);
  expect(quickest({ ...profile, mode: 'sequence', sequence: one, at: 'pointer' })).toBe(100);
});

test('a run needs something to click', () => {
  const click = {
    kind: 'click',
    targetId: null,
    button: null,
    intervalMs: null,
    repeat: 1,
  } as const;
  const wait = { kind: 'wait', ms: 5 } as const;
  const profile = (change: object, steps: Library['profiles'][0]['sequence']['steps'] = []) =>
    ({ ...game, targets: [], sequence: { steps, loops: 1 }, ...change }) as typeof game;
  const line = { mode: 'sequence' };
  expect(ready(profile({}))).toBe(false);
  expect(ready(profile({ targets: [cookie] }))).toBe(true);
  expect(ready(profile({ at: 'pointer' }))).toBe(true);
  expect(ready(profile({ ...line, targets: [cookie] }, [wait]))).toBe(false);
  expect(ready(profile({ ...line, targets: [cookie] }, [click]))).toBe(true);
  expect(ready(profile(line, [click]))).toBe(false);
  expect(ready(profile({ ...line, at: 'pointer' }, [wait]))).toBe(false);
  expect(ready(profile({ ...line, at: 'pointer' }, [wait, click]))).toBe(true);
});

test('steps without a target get the first one as soon as there is one', () => {
  const click = {
    kind: 'click',
    targetId: null,
    button: null,
    intervalMs: null,
    repeat: 1,
  } as const;
  const steps = [{ ...click }, { kind: 'wait', ms: 5 }, { ...click, targetId: far.id }] as const;
  const profile = (targets: (typeof cookie)[]) =>
    structuredClone({ ...game, targets, sequence: { steps: [...steps], loops: 1 } });
  const ids = (one: typeof game) =>
    one.sequence.steps.map((step) => (step.kind === 'click' ? step.targetId : step.ms));
  const some = profile([cookie, far]);
  complete(some);
  expect(ids(some)).toEqual([cookie.id, 5, far.id]);
  const none = profile([]);
  complete(none);
  expect(ids(none)).toEqual([null, 5, far.id]);
});

test('the target has the name of its program and of what is pressed', () => {
  expect(nameOf('es', cookie, 'press')).toBe('un botón de Google Chrome');
  expect(nameOf('en', cookie, 'point')).toBe('a point in Google Chrome');
  expect(nameOf('ca', far, 'point')).toBe('un punt de Juego de Ñandú');
  const odd = structuredClone(cookie);
  if (odd.place.control) odd.place.control.type = 50033;
  odd.place.program = 'GAME.EXE';
  expect(nameOf('ca', odd, 'press')).toBe('un control de GAME');
});

test('the strictest advice counts', () => {
  const fact = { id: 'a', method: 'press', other: false } as const;
  const facts = (['free', 'point', 'part'] as const).map((advice, i) => ({
    ...fact,
    id: String(i),
    advice,
  }));
  expect(strictest(facts, ['0', '2'])).toBe('part');
  expect(strictest(facts, ['0', '1', '2'])).toBe('point');
  expect(strictest(facts, [])).toBeNull();
});

test('the state has one word, and what the person ended is idle', () => {
  expect(stateOf(null)).toBe('IDLE');
  expect(stateOf(report('running'))).toBe('RUNNING');
  expect(stateOf(report('waiting', 'gone'))).toBe('WAITING');
  expect(stateOf(report('paused', 'person'))).toBe('PAUSED');
  expect(stateOf(report('ended', 'person'))).toBe('IDLE');
  expect(stateOf(report('ended', 'limit'))).toBe('ENDED');
});

test('the window has another color while it clicks and while it needs the person', () => {
  const faces = [
    [null, 'rest'],
    [report('running'), 'run'],
    [report('waiting', 'edge'), 'wait'],
    // At the pointer this is only the way to the game.
    [report('waiting', 'away'), 'run'],
    [report('waiting', 'administrator'), 'wait'],
    [report('paused', 'person'), 'wait'],
    [report('paused', 'slept'), 'wait'],
    [report('paused', 'resized'), 'wait'],
    [report('ended', 'limit'), 'rest'],
  ] as const;
  for (const [run, face] of faces) expect(faceOf(run)).toBe(face);
});

test('the reason of the run comes first, then the answer of Try, then the advice', () => {
  const sent = { outcome: 'sent', another: true } as const;
  expect(lineOf(report('waiting', 'edge'), sent, 'free')).toEqual({
    ...{ word: 'wait.edge', strong: true, bare: true, run: true },
  });
  expect(lineOf(report('paused', 'slept'), sent, 'free')).toEqual({
    ...{ word: 'pause.slept', strong: true, bare: true, run: true },
  });
  expect(lineOf(report('waiting', 'away'), sent, null)).toEqual({
    ...{ word: 'wait.away', bare: true, run: true },
  });
  // The click before a run has nothing to say any more.
  expect(lineOf(report('running'), sent, 'free')).toEqual({ word: 'advice.free' });
  expect(lineOf(report('paused', 'person'), sent, 'free')).toEqual({ word: 'advice.free' });
  expect(lineOf(report('paused', 'person'), null, 'part')).toEqual({ word: 'advice.part' });
  expect(lineOf(report('ended', 'person'), null, 'free')).toEqual({ word: 'advice.free' });
  // Nothing else says that it is over, so the line keeps its state.
  expect(lineOf(report('ended', 'done'), null, 'free')).toEqual({ word: 'end.done', run: true });
  expect(lineOf(report('ended', 'closed'), null, 'free')).toEqual({
    ...{ word: 'end.closed', strong: true, run: true },
  });
  expect(lineOf(null, null, null)).toBeNull();
});

test('Try asks whether anything happened, and gives up after the last way', () => {
  const line = (outcome: 'sent' | 'none' | 'skipped', another = false) =>
    lineOf(null, { outcome, another }, 'free');
  expect(line('sent', true)).toEqual({ word: 'try.sent', ask: 'try.another' });
  expect(line('sent')).toEqual({ word: 'try.sent', ask: 'try.nothing' });
  expect(line('none')).toEqual({ word: 'try.none', strong: true });
  expect(line('skipped', true)).toEqual({ word: 'try.skipped', strong: true });
});

test('Try does not wait, so it leaves out that word', () => {
  for (const [outcome, word] of [
    ['sight', 'wait.sight'],
    ['silent', 'wait.silent'],
    ['closed', 'end.closed'],
    ['failed', 'end.failed'],
  ] as const)
    expect(lineOf(null, { outcome, another: true }, 'free')).toEqual({
      ...{ word, strong: true, bare: true },
    });
  expect(bare('En espera: el programa no responde.')).toBe('El programa no responde.');
  for (const [key, texts] of Object.entries(words))
    if (/^(wait|pause|end)\./.test(key))
      for (const text of texts) expect(text).toMatch(/^[^:]+: \S/);
});
