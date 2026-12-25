import { describe, it, expect } from 'vitest';
import {
  checkLibrary,
  checkProfile,
  checkSpec,
  fromCps,
  interval,
  toCps,
} from '../src/core/validate';
import { getActive, LIMITS, newLibrary, newProfile, problem, uid } from '../src/core/model';
import { compile } from '../src/core/program';

describe('numeric boundaries', () => {
  it.each([NaN, Infinity, -Infinity, -2, 0, '10', null, undefined, {}, []])(
    'rejects %s',
    (value) => {
      for (const convert of [interval, fromCps, toCps])
        expect(() => convert(value)).toThrow('range');
    },
  );
  it('validates fractional rates and boundaries without quantizing', () => {
    for (const ms of [1, 1.5, 1000 / 7, 1000, 86_400_000])
      expect(fromCps(toCps(ms))).toBeCloseTo(ms, 7);
    expect(fromCps(1000)).toBe(1);
    for (const ms of [0.9, LIMITS.interval + 1]) expect(() => interval(ms)).toThrow();
    for (const cps of [1000.00001, 0.000001]) expect(() => fromCps(cps)).toThrow();
  });
});

describe('defensive model', () => {
  it('round-trips the default schema and IDs', () => {
    const lib = newLibrary();
    checkLibrary(structuredClone(lib));
    expect(getActive(lib).id).toBe(lib.active);
    expect(uid()).toHaveLength(24);
    expect(problem(new Error('no page data'))).toBe('failed');
  });
  it.each([
    { name: '  ' },
    { name: 'test\u202e' },
    { name: 'x'.repeat(61) },
    { delayMs: 0.1 },
    { button: 'aux' },
    { extra: true },
    { limit: { kind: 'count', value: 0 } },
    { limit: { kind: 'duration', value: NaN } },
    { limit: { kind: 'infinite', value: 5 } },
    { targets: new Array(4) },
    { markers: 1 },
    { mode: 'malformed' },
    { macroId: 'oops' },
    { sequence: { steps: [{ kind: 'wait', ms: 0 }], loops: 1 } },
    { sequence: { steps: [{ kind: 'script', code: 'x' }], loops: 1 } },
  ])('rejects unsafe configuration %j', (bad) =>
    expect(() => checkProfile({ ...newProfile('A'), ...bad })).toThrow(),
  );
  it('rejects unknown object types and dangling references', () => {
    const lib = newLibrary(),
      p = getActive(lib);
    p.sequence.steps.push({
      kind: 'click',
      targetId: uid(),
      repeat: 1,
      button: null,
      intervalMs: null,
    });
    expect(() => checkLibrary(lib)).toThrow();
    expect(() => checkLibrary({ ...lib, profiles: [newProfile('B')] })).toThrow();
    expect(() => checkLibrary({ ...lib, schema: 2 })).toThrow('version');
    // Only a real list can be too long. Anything else is malformed.
    for (const profiles of [{}, null, 'many', { length: 1 }])
      expect(() => checkLibrary({ ...lib, profiles })).toThrow('invalid');
    expect(() =>
      checkLibrary({ ...lib, profiles: Array.from({ length: 1000 }, () => lib.profiles[0]) }),
    ).toThrow('capacity');
    expect(() => checkProfile(new Date())).toThrow();
    expect(() => checkProfile(JSON.parse('{"__proto__":{}}'))).toThrow();
  });
  it('rejects unplayable tracks, accepts empty drafts', () => {
    const p = newProfile('Empty');
    p.targets = [];
    checkProfile(p);
    expect(() => compile(p)).toThrow('empty');
    p.mode = 'macro';
    expect(() => compile(p)).toThrow('empty');
    p.mode = 'sequence';
    p.sequence.steps.push({ kind: 'wait', ms: 20 });
    expect(() => compile(p)).toThrow('empty');
  });
  it('restricts target addresses without parsing CSS selectors', () => {
    const element = { kind: 'element', ref: uid(), path: [0, 1], tag: 'button', u: 0, v: 1 };
    checkSpec(element);
    checkSpec({ ...element, path: Array(LIMITS.depth).fill(1), tag: 'foreignObject' });
    checkSpec({ kind: 'point', x: -10, y: 22 });
    for (const patch of [
      { path: [-1] },
      { path: [] },
      { path: Array(LIMITS.depth + 1).fill(1) },
      { tag: 'button:nth-child(2)' },
      { tag: 'a b' },
      { tag: '<b>' },
      { tag: 'x'.repeat(101) },
      { v: 1.1 },
      { id: 'bad' },
    ])
      expect(() => checkSpec({ ...element, ...patch })).toThrow();
  });
});
