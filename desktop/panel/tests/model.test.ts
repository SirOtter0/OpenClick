import { expect, test } from 'vitest';
import saved from '../../shared/library.json';
import words from '../../shared/words.json';
import {
  bare,
  clock,
  done,
  faceOf,
  intervalOf,
  lineOf,
  markOf,
  marks,
  nameOf,
  newProfile,
  newTarget,
  paced,
  rateOf,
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

test('the line below the speed has marks that are easy to say', () => {
  expect([marks[0], marks.at(-1)]).toEqual([1, 100]);
  expect(marks).toEqual([...marks].sort((a, b) => a - b));
  expect(marks.map(markOf)).toEqual(marks.map((_, at) => at));
  // Any other speed is at the nearest one.
  expect([markOf(0.2), markOf(9.4), markOf(13)]).toEqual([0, marks.indexOf(10), marks.indexOf(12)]);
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
});

test('only what a sequence clicks counts', () => {
  const profile = { ...structuredClone(two), targets: [cookie, far] };
  expect(used({ ...profile, mode: 'click' })).toEqual([cookie, far]);
  expect(used({ ...profile, mode: 'sequence' })).toEqual([far]);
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
    [report('paused', 'person'), 'rest'],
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
