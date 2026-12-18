import { describe, it, expect, vi, afterEach } from 'vitest';
import { ClickEngine } from '../src/core/engine';
import { Fault, newProfile, newTarget } from '../src/core/model';
import type { Profile } from '../src/core/model';
import { Scheduler, nextBeat, pageClock, timeoutClock } from '../src/core/clock';
import { FakeClock } from './fake-clock';

function scenario(overrides: Partial<Profile> = {}) {
  const clock = new FakeClock();
  const states: string[] = [];
  const times: number[] = [];
  const buttons: string[] = [];
  const engine = new ClickEngine(
    clock,
    (c) => {
      times.push(clock.now());
      buttons.push(c.button);
      return 5;
    },
    (s) => states.push(s),
  );
  const profile = { ...newProfile('test'), ...overrides };
  return { clock, engine, states, times, profile, buttons };
}

describe('session state and statistics', () => {
  it('ends a finite run exactly once and counts logical actions separately from events', () => {
    const { clock, engine, states, times, profile } = scenario({
      limit: { kind: 'count', value: 3 },
    });
    expect(engine.snapshot().state).toBe('IDLE');
    engine.start(profile);
    expect(clock.pending.size).toBe(1);
    clock.advance(4000);
    expect(times).toEqual([0, 100, 200]);
    expect(engine.snapshot()).toMatchObject({
      state: 'IDLE',
      actions: 3,
      events: 15,
      elapsedMs: 200,
      progress: 1,
      requestedCps: 10,
      effectiveCps: 10,
    });
    expect(clock.pending.size).toBe(0);
    engine.stop();
    engine.pause();
    engine.resume();
    engine.stop();
    expect(states).toEqual(['RUNNING', 'STOPPING', 'IDLE']);
  });
  it('isolates settings on start and refuses duplicate starts, including paused ones', () => {
    const { clock, engine, times, profile } = scenario();
    engine.start(profile);
    profile.intervalMs = 1;
    expect(() => engine.start(profile)).toThrow('busy');
    clock.advance(100);
    engine.pause();
    expect(() => engine.start(profile)).toThrow('busy');
    expect(times).toEqual([0, 100]);
    expect(clock.pending.size).toBe(0);
    engine.stop();
    engine.stop();
    engine.start(profile);
    clock.advance(2);
    expect(times).toEqual([0, 100, 100, 101, 102]);
  });
  it('freezes initial delay and active time across repeated pauses', () => {
    const { clock, engine, times, profile } = scenario({
      delayMs: 250,
      limit: { kind: 'duration', value: 200 },
    });
    engine.start(profile);
    clock.advance(100);
    engine.pause();
    engine.pause();
    clock.advance(500);
    expect(engine.snapshot()).toMatchObject({
      state: 'PAUSED',
      remainingDelayMs: 150,
      actions: 0,
      runElapsedMs: 0,
    });
    engine.resume();
    engine.resume();
    clock.advance(230);
    engine.pause();
    clock.advance(5000);
    expect(times).toEqual([750]);
    expect(engine.snapshot().elapsedMs).toBe(80);
    engine.resume();
    clock.advance(119);
    expect(times).toEqual([750, 5850]);
    expect(engine.active).toBe(true);
    clock.advance(1);
    expect(engine.snapshot()).toMatchObject({ state: 'IDLE', progress: 1, elapsedMs: 200 });
  });
  it('ends before a long interval and never dispatches when woken past a duration', () => {
    const { clock, engine, times, profile } = scenario({ limit: { kind: 'duration', value: 20 } });
    engine.start(profile);
    clock.advance(20);
    expect(times).toEqual([0]);
    expect(engine.active).toBe(false);
    engine.start(profile);
    clock.time += 25;
    clock.advance(0);
    expect(times).toEqual([0]);
    expect(engine.snapshot().progress).toBe(1);
  });
  it('resets metrics without extending the action budget', () => {
    const { clock, engine, times, profile } = scenario({ limit: { kind: 'count', value: 5 } });
    engine.start(profile);
    clock.advance(220);
    engine.reset();
    expect(engine.snapshot()).toMatchObject({
      actions: 0,
      events: 0,
      runActions: 3,
      progress: 0.6,
      elapsedMs: 0,
    });
    clock.advance(500);
    expect(times).toHaveLength(5);
    expect(engine.snapshot()).toMatchObject({
      events: 10,
      actions: 2,
      effectiveCps: 10,
      elapsedMs: 180,
      progress: 1,
    });
    engine.reset();
    expect(engine.snapshot().actions).toBe(0);
  });
  it('arms on a cursor event without consuming delay or polling', () => {
    const { clock, engine, times, profile } = scenario({ delayMs: 10 });
    engine.start(profile, true);
    clock.advance(4000);
    expect(clock.pending.size).toBe(0);
    expect(engine.snapshot().awaiting).toBe(true);
    engine.pause();
    engine.cursorReady();
    clock.advance(1000);
    expect(times).toHaveLength(0);
    engine.resume();
    engine.cursorReady();
    clock.advance(10);
    expect(times).toEqual([5010]);
    engine.stop();
    engine.start(profile, true);
    engine.stop();
    engine.cursorReady();
    clock.advance(100);
    expect(times).toHaveLength(1);
  });
  it('cancels a delayed run, stale callback and a late dispatch', () => {
    const { clock, engine, times, profile } = scenario({ delayMs: 1000 });
    engine.start(profile);
    const stale = [...clock.pending.keys()][0];
    engine.stop();
    engine.start(profile);
    stale?.();
    expect(clock.pending.size).toBe(1);
    clock.time = 1940;
    clock.advance(0);
    expect(times).toEqual([1940]);
    expect(engine.snapshot().meanLagMs).toBe(940);
    clock.advance(99);
    expect(times).toEqual([1940]);
    clock.advance(1);
    expect(times).toEqual([1940, 2040]);
    expect(engine.snapshot().meanLagMs).toBe(470);
  });
  it('disarms on a dispatch error and permits explicit recovery', () => {
    const clock = new FakeClock();
    const engine = new ClickEngine(clock, () => {
      throw new Fault('hidden');
    });
    engine.start(newProfile('a'));
    clock.advance(100);
    expect(engine.snapshot()).toMatchObject({ state: 'ERROR', error: 'hidden', events: 0 });
    expect(clock.pending.size).toBe(0);
    engine.stop();
    expect(engine.snapshot().error).toBeNull();
    engine.fail('missing');
    engine.start(newProfile('b'));
    expect(engine.snapshot().state).toBe('RUNNING');
  });
  it('never rearms after synchronous stop in a handler', () => {
    const clock = new FakeClock();
    const engine = new ClickEngine(clock, () => {
      engine.stop();
      return 5;
    });
    engine.start(newProfile('a'));
    clock.advance(1000);
    expect(clock.pending.size).toBe(0);
    expect(engine.active).toBe(false);
  });
  it('handles scheduled pauses during dispatch', () => {
    const clock = new FakeClock();
    const engine = new ClickEngine(clock, () => {
      engine.pause();
      return 5;
    });
    engine.start(newProfile('a'));
    clock.advance(1000);
    expect(clock.pending.size).toBe(0);
    expect(engine.snapshot().actions).toBe(1);
    engine.resume();
    clock.advance(101);
    expect(engine.snapshot().actions).toBe(2);
  });
  it('rotates multiple targets with per-target time and button overrides', () => {
    const targets = [
      newTarget({ kind: 'cursor' }),
      { ...newTarget({ kind: 'point', x: 0, y: 0 }), button: 'double' as const, intervalMs: 20 },
    ];
    const { engine, clock, buttons, times, profile } = scenario({
      targets,
      limit: { kind: 'count', value: 4 },
    });
    engine.start(profile);
    clock.advance(1000);
    expect(buttons).toEqual(['left', 'double', 'left', 'double']);
    expect(times).toEqual([0, 100, 120, 220]);
  });
});

describe('monotonic scheduling', () => {
  afterEach(() => {
    vi.useRealTimers();
  });
  it('corrects moderate drift and drops missed slots', () => {
    expect(nextBeat(100, 50, 106, 108)).toBe(150);
    expect(nextBeat(100, 50, 148, 149)).toBe(173);
    expect(nextBeat(100, 50, 260, 261)).toBe(311);
  });
  it('rejects early wakeups and stale tasks', () => {
    const clock = new FakeClock();
    const scheduler = new Scheduler(clock);
    const run = vi.fn();
    scheduler.at(4.5, run);
    clock.advance(4);
    expect(run).not.toHaveBeenCalled();
    clock.advance(1);
    expect(run).toHaveBeenCalledOnce();
    scheduler.at(5, run);
    scheduler.clear();
    clock.advance(20);
    expect(run).toHaveBeenCalledOnce();
  });
  it('supports real timeout cancellation with simulated platform timers', () => {
    vi.useFakeTimers();
    const spy = vi.fn();
    expect(pageClock({})).toBe(timeoutClock);
    timeoutClock.after(20, spy)();
    vi.advanceTimersByTime(40);
    expect(spy).not.toHaveBeenCalled();
    expect(timeoutClock.now()).toBeGreaterThanOrEqual(0);
  });
  it('aborts pending postTask and prevents duplicate task invocation', async () => {
    let fire: (() => void) | undefined;
    const clock = pageClock({
      scheduler: {
        postTask: async (fn) => {
          fire = fn;
        },
      },
    });
    const spy = vi.fn();
    clock.after(1, spy)();
    fire?.();
    expect(spy).not.toHaveBeenCalled();
    clock.after(2, spy);
    fire?.();
    fire?.();
    expect(spy).toHaveBeenCalledOnce();
  });
  it('does not request an immediate task for a sub-millisecond remainder', () => {
    const clock = new FakeClock();
    const scheduler = new Scheduler(clock);
    const fire = vi.fn();
    clock.time = 7.6;
    scheduler.at(8, fire);
    expect([...clock.pending.values()]).toEqual([8.6]);
    clock.advance(0.39);
    expect(fire).not.toHaveBeenCalled();
    clock.advance(1);
    expect(fire).toHaveBeenCalledOnce();
  });
  it('keeps long delays on one cancellable native timer', () => {
    vi.useFakeTimers();
    const postTask = vi.fn(async () => {});
    const clock = pageClock({ scheduler: { postTask } });
    const run = vi.fn();
    clock.after(4, run);
    const cancel = clock.after(15, run);
    cancel();
    vi.advanceTimersByTime(40);
    expect(postTask).not.toHaveBeenCalled();
    expect(run).toHaveBeenCalledOnce();
  });
  it('uses a cancellable fallback if delayed tasks are unavailable', async () => {
    vi.useFakeTimers();
    const spy = vi.fn();
    const clock = pageClock({
      scheduler: {
        postTask: async () => {
          throw new Error();
        },
      },
    });
    clock.after(2, spy);
    await vi.advanceTimersByTimeAsync(20);
    expect(spy).toHaveBeenCalledOnce();
    const cancel = pageClock({
      scheduler: {
        postTask() {
          throw new Error();
        },
      },
    }).after(3, spy);
    cancel();
    await vi.advanceTimersByTimeAsync(50);
    expect(spy).toHaveBeenCalledOnce();
  });
});
