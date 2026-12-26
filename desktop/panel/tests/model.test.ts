import { expect, test } from 'vitest';
import saved from '../../shared/library.json';
import words from '../../shared/words.json';
import {
  bare,
  lineOf,
  nameOf,
  newProfile,
  newTarget,
  paced,
  stateOf,
  strictest,
  used,
  view,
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

test('a double click never starts faster than the browser can tell it apart', () => {
  expect(paced('double', 100)).toBe(700);
  expect(paced('double', 900)).toBe(900);
  expect(paced('left', 100)).toBe(100);
});

test('only what a sequence clicks counts', () => {
  const profile = { ...structuredClone(two), targets: [cookie, far] };
  expect(used({ ...profile, mode: 'click' })).toEqual([cookie, far]);
  expect(used({ ...profile, mode: 'sequence' })).toEqual([far]);
});

test('the target has the name of its program and of what is pressed', () => {
  expect(nameOf('es', cookie, 'press')).toBe('Google Chrome · Botón');
  expect(nameOf('en', cookie, 'point')).toBe('Google Chrome · 212, 431');
  expect(nameOf('es', far, 'point')).toBe('Juego de Ñandú · 10, 20');
  const odd = structuredClone(cookie);
  if (odd.place.control) odd.place.control.type = 50033;
  odd.place.program = 'GAME.EXE';
  expect(nameOf('ca', odd, 'press')).toBe('GAME · Control');
});

test('the strictest advice counts', () => {
  const fact = { id: 'a', method: 'press', other: false, bound: true } as const;
  const facts = (['free', 'point', 'edge'] as const).map((advice, i) => ({
    ...fact,
    id: String(i),
    advice,
  }));
  expect(strictest(facts, ['0', '2'])).toBe('edge');
  expect(strictest(facts, ['0', '1', '2'])).toBe('point');
  expect(strictest(facts, [])).toBeNull();
});

test('a run looks the same as in the extension while it waits', () => {
  const shown = view(report('waiting', 'sight'));
  expect(shown).toMatchObject({ tool: 'none', recorded: 0, backgroundId: null });
  expect(shown?.stats).toMatchObject({ state: 'RUNNING', awaiting: false, actions: 3 });
  expect(view(null)).toBeNull();
});

test('the state has one word, and what the person ended is idle', () => {
  expect(stateOf(null)).toBe('IDLE');
  expect(stateOf(report('running'))).toBe('RUNNING');
  expect(stateOf(report('waiting', 'gone'))).toBe('WAITING');
  expect(stateOf(report('paused', 'person'))).toBe('PAUSED');
  expect(stateOf(report('ended', 'person'))).toBe('IDLE');
  expect(stateOf(report('ended', 'limit'))).toBe('ENDED');
});

test('the reason of the run comes first, then the answer of Try, then the advice', () => {
  const sent = { outcome: 'sent', another: true } as const;
  expect(lineOf(report('waiting', 'edge'), sent, 'free')).toEqual({
    word: 'wait.edge',
    tone: 'warn',
  });
  expect(lineOf(report('running'), sent, 'free')).toMatchObject({ word: 'try.sent' });
  expect(lineOf(report('paused', 'person'), null, 'part')).toEqual({
    word: 'advice.part',
    tone: 'info',
  });
  expect(lineOf(report('ended', 'person'), null, 'free')).toEqual({
    word: 'advice.free',
    tone: 'good',
  });
  expect(lineOf(report('ended', 'done'), null, 'free')).toEqual({ word: 'end.done', tone: 'good' });
  expect(lineOf(report('ended', 'closed'), null, 'free')).toEqual({
    word: 'end.closed',
    tone: 'warn',
  });
  expect(lineOf(null, null, null)).toBeNull();
});

test('Try asks whether anything happened, and gives up after the last way', () => {
  expect(lineOf(null, { outcome: 'sent', another: true }, 'free')).toEqual({
    word: 'try.sent',
    tone: 'good',
    ask: 'try.another',
  });
  expect(lineOf(null, { outcome: 'sent', another: false }, 'free')).toEqual({
    word: 'try.sent',
    tone: 'good',
    ask: 'try.nothing',
  });
  expect(lineOf(null, { outcome: 'none', another: false }, 'free')).toEqual({
    word: 'try.none',
    tone: 'warn',
  });
  expect(lineOf(null, { outcome: 'skipped', another: true }, 'free')).toEqual({
    word: 'try.skipped',
    tone: 'warn',
  });
});

test('Try does not wait, so it leaves out that word', () => {
  for (const [outcome, word] of [
    ['sight', 'wait.sight'],
    ['silent', 'wait.silent'],
    ['closed', 'end.closed'],
    ['failed', 'end.failed'],
  ] as const)
    expect(lineOf(null, { outcome, another: true }, 'free')).toEqual({
      word,
      tone: 'warn',
      bare: true,
    });
  expect(bare('En espera: el programa no responde.')).toBe('El programa no responde.');
  for (const [key, texts] of Object.entries(words))
    if (/^(wait|end)\./.test(key)) for (const text of texts) expect(text).toMatch(/^[^:]+: \S/);
});
