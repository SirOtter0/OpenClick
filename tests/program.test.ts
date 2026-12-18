import { describe, it, expect } from 'vitest';
import { newTarget, newProfile, uid, LIMITS } from '../src/core/model';
import type { Step } from '../src/core/model';
import { ClickEngine } from '../src/core/engine';
import { compile } from '../src/core/program';
import { FakeClock } from './fake-clock';

function sequence() {
  const p = newProfile('Actions');
  const a = newTarget({ kind: 'point', x: 10, y: 15 });
  const b = newTarget({ kind: 'point', x: 70, y: 20 });
  a.intervalMs = 20;
  b.button = 'middle';
  p.targets = [a, b];
  p.mode = 'sequence';
  const click = (targetId: string, repeat = 1): Step => ({
    kind: 'click',
    targetId,
    repeat,
    button: null,
    intervalMs: null,
  });
  p.sequence = { steps: [click(a.id, 2), { kind: 'wait', ms: 35 }, click(b.id)], loops: 2 };
  const log: string[] = [];
  const clock = new FakeClock();
  const engine = new ClickEngine(clock, (c) => {
    log.push(clock.time + ' ' + c.button);
    return 5;
  });
  return { p, a, b, engine, log, clock, click };
}

describe('sequence and macro execution', () => {
  it('runs targets in order, inherits overrides and inserts real waits instead of stacking intervals', () => {
    const { p, engine, clock, log } = sequence();
    engine.start(p);
    clock.advance(500);
    expect(log).toEqual(['0 left', '20 left', '55 middle', '155 left', '175 left', '210 middle']);
    expect(engine.snapshot()).toMatchObject({ loops: 2, progress: 1, actions: 6, state: 'IDLE' });
    expect(clock.pending.size).toBe(0);
  });
  it('survives a pause half way through a wait and a repeated action', () => {
    const { p, engine, clock, log } = sequence();
    engine.start(p);
    clock.advance(15);
    engine.pause();
    expect(engine.snapshot().repetition).toBe(1);
    clock.advance(200);
    engine.resume();
    clock.advance(25);
    expect(engine.snapshot().actionIndex).toBe(1);
    engine.pause();
    clock.advance(500);
    engine.resume();
    clock.advance(14);
    expect(log).toEqual(['0 left', '220 left']);
    clock.advance(1);
    expect(log.at(-1)).toBe('755 middle');
    engine.stop();
    expect(clock.pending.size).toBe(0);
  });
  it('supports initial, consecutive and final waits', () => {
    const { p, engine, clock, log, click, a } = sequence();
    p.delayMs = 5;
    p.sequence = {
      steps: [
        { kind: 'wait', ms: 6 },
        { kind: 'wait', ms: 9 },
        click(a.id),
        { kind: 'wait', ms: 15 },
      ],
      loops: 1,
    };
    engine.start(p);
    clock.advance(34);
    expect(engine.active).toBe(true);
    expect(log).toEqual(['20 left']);
    clock.advance(1);
    expect(engine.active).toBe(false);
  });
  it('uses step overrides before target and profile defaults', () => {
    const { p, engine, clock, log, b } = sequence();
    p.sequence = {
      steps: [{ kind: 'click', button: 'right', targetId: b.id, intervalMs: 10, repeat: 3 }],
      loops: 1,
    };
    engine.start(p);
    clock.advance(50);
    expect(log).toEqual(['0 right', '10 right', '20 right']);
  });
  it('keeps bounded state with infinite loops, long sequences and many repetitions', () => {
    const { p, engine, clock, click, b } = sequence();
    p.sequence = {
      steps: Array.from({ length: LIMITS.steps }, () => click(b.id, LIMITS.repeats)),
      loops: 0,
    };
    expect(compile(p).instructions).toHaveLength(LIMITS.steps);
    engine.start(p);
    clock.advance(1000);
    expect(clock.pending.size).toBe(1);
    engine.stop();
    expect(clock.pending.size).toBe(0);
    p.sequence.steps = [click(b.id)];
    engine.start(p);
    clock.advance(1500);
    expect(engine.snapshot()).toMatchObject({ loops: 16, progress: null });
    engine.stop();
  });
  it('replays a selected macro independently of click limits and the main targets', () => {
    const { p, engine, clock, log } = sequence();
    p.macros = [{ id: uid(), name: 'first', targets: p.targets, ...p.sequence }];
    p.macroId = p.macros[0]?.id ?? null;
    p.mode = 'macro';
    p.targets = [];
    p.sequence = { steps: [], loops: 1 };
    p.limit = { kind: 'count', value: 1 };
    engine.start(p);
    clock.advance(1000);
    expect(log).toHaveLength(6);
    expect(engine.snapshot().mode).toBe('macro');
  });
  it('rejects duplicate IDs, missing references and excessively nested repeats before scheduling', () => {
    const { p, engine, a, clock } = sequence();
    p.sequence.loops = 1.5;
    expect(() => engine.start(p)).toThrow('range');
    p.sequence.loops = 1;
    p.targets = [a, a];
    expect(() => engine.start(p)).toThrow('invalid');
    p.targets = [a];
    expect(() => engine.start(p)).toThrow('invalid');
    expect(clock.pending.size).toBe(0);
  });
});
