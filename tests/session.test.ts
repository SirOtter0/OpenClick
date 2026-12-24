// @vitest-environment jsdom
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { newProfile, newTarget, uid } from '../src/core/model';
import type { Action, Command } from '../src/platform/protocol';
import {
  checkStatus,
  checkCommand,
  checkReport,
  checkUi,
  checkView,
  respond,
  unwrap,
} from '../src/platform/protocol';
import { PageSession } from '../src/page/session';
import { FakeClock } from './fake-clock';
Reflect.deleteProperty(document, 'defaultView');
let page: PageSession;
let clock: FakeClock;
let valid = true;
let target: HTMLButtonElement;
const notify = vi.fn(async () => {});
const start = (): Action => ({
  op: 'start',
  profile: { ...newProfile('A'), targets: [newTarget({ kind: 'point', x: 10, y: 15 })] },
  locale: 'es',
});
const acrossTabs = (): Extract<Action, { op: 'background' }> => ({
  op: 'background',
  locale: 'es',
  runId: uid(),
  profile: { ...newProfile('A'), targets: [newTarget({ kind: 'point', x: 10, y: 15 })] },
});
const command = (action: Action): Command => ({
  action,
  channel: 'page',
  documentId: page.status().documentId,
  id: uid(),
  expires: Date.now() + 1000,
});
const run = (action: Action) => page.run(command(action));
const stamp = { revision: 0, profileId: uid(), macroId: null };
function hidden(isHidden: boolean) {
  Object.defineProperty(document, 'hidden', { value: isHidden, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}
beforeEach(() => {
  notify.mockClear();
  valid = true;
  clock = new FakeClock();
  hidden(false);
  page = new PageSession({ valid: () => valid, notify }, clock);
  page.bind();
  target = document.createElement('button');
  document.body.replaceChildren(target);
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => target });
});
afterEach(() => {
  page.dispose();
  vi.useRealTimers();
});

describe('per-document lifecycle', () => {
  it('deduplicates requests, maintains one session and releases every scheduled action', () => {
    const request = command(start());
    page.run(request);
    page.run(request);
    expect(clock.pending.size).toBe(1);
    expect(() => run(start())).toThrow('busy');
    clock.advance(250);
    expect(run({ op: 'status' }).stats.actions).toBe(3);
    expect(run({ op: 'pause' }).stats.state).toBe('PAUSED');
    expect(run({ op: 'resume' }).stats.state).toBe('RUNNING');
    expect(run({ op: 'reset' }).stats.actions).toBe(0);
    run({ op: 'stop' });
    run({ op: 'stop' });
    expect(page.run(request).stats.state).toBe('IDLE');
    expect(clock.pending.size).toBe(0);
  });
  it('pauses on tab changes and requires a manual resume', () => {
    run(start());
    clock.advance(40);
    hidden(true);
    expect(page.status().stats.state).toBe('PAUSED');
    expect(() => run({ op: 'resume' })).toThrow('inactive');
    hidden(false);
    clock.advance(400);
    expect(page.status().stats.actions).toBe(1);
    run({ op: 'resume' });
    clock.advance(60);
    expect(page.status().stats.actions).toBe(2);
  });
  it('keeps only an explicitly authorized point running and ends at the original count', () => {
    const action = acrossTabs();
    action.profile.limit = { kind: 'count', value: 5 };
    checkCommand(command(action));
    const click = vi.fn();
    target.addEventListener('click', click);
    run(action);
    clock.advance(40);
    hidden(true);
    clock.advance(270);
    const state = page.status();
    checkStatus(state);
    expect(state.backgroundId).toBe(action.runId);
    expect(state.stats.actions).toBe(4);
    hidden(false);
    hidden(true);
    clock.advance(1000);
    expect(click).toHaveBeenCalledTimes(5);
    expect(clock.pending.size).toBe(0);
    expect(page.status().backgroundId).toBeNull();
    expect(notify).toHaveBeenCalledWith({ type: 'ended', runId: action.runId });
    hidden(false);
    run(start());
    hidden(true);
    expect(page.status().stats.state).toBe('PAUSED');
  });
  it('does not start or resume in a hidden tab, including a delayed run', () => {
    const action = acrossTabs();
    action.profile.delayMs = 250;
    hidden(true);
    expect(() => run(action)).toThrow('inactive');
    expect(clock.pending.size).toBe(0);
    hidden(false);
    run(action);
    clock.advance(100);
    hidden(true);
    clock.advance(100);
    expect(page.status().stats.actions).toBe(0);
    clock.advance(90);
    expect(page.status().stats.actions).toBe(1);
    run({ op: 'pause' });
    expect(() => run({ op: 'resume' })).toThrow('inactive');
    hidden(false);
    clock.advance(1000);
    expect(page.status().stats.actions).toBe(1);
    run({ op: 'resume' });
    hidden(true);
    clock.advance(100);
    expect(page.status().stats.actions).toBe(2);
  });
  it('binds a delayed background point before it can move onto a replacement', () => {
    const action = acrossTabs();
    action.profile.delayMs = 500;
    run(action);
    hidden(true);
    const original = target;
    target = document.createElement('button');
    const click = vi.fn();
    target.addEventListener('click', click);
    original.replaceWith(target);
    clock.advance(600);
    expect(click).not.toHaveBeenCalled();
    expect(page.status()).toMatchObject({
      backgroundId: null,
      issue: 'blocked',
      stats: { state: 'ERROR', actions: 0 },
    });
    expect(clock.pending.size).toBe(0);
  });
  it('allows remote stop only for the chosen run and drops permission on navigation', () => {
    const action = acrossTabs();
    run(action);
    hidden(true);
    clock.advance(30);
    run({ op: 'stopBackground', runId: uid() });
    expect(page.status().stats.state).toBe('RUNNING');
    const stop = command({ op: 'stopBackground', runId: action.runId });
    checkCommand(stop);
    page.run(stop);
    expect(clock.pending.size).toBe(0);
    hidden(false);
    run(acrossTabs());
    run(stop.action);
    expect(page.status().stats.state).toBe('RUNNING');
    hidden(true);
    window.dispatchEvent(new Event('pagehide'));
    expect(page.status().backgroundId).toBeNull();
    clock.advance(600);
    expect(page.status().stats.actions).toBe(0);
    expect(clock.pending.size).toBe(0);
  });
  it('checks time budgets, loss of the toolbar and extension invalidation while hidden', async () => {
    const action = acrossTabs();
    action.profile.limit = { kind: 'duration', value: 270 };
    run(action);
    hidden(true);
    clock.advance(1500);
    expect(page.status()).toMatchObject({
      backgroundId: null,
      stats: { actions: 3, state: 'IDLE' },
    });
    hidden(false);
    run(acrossTabs());
    hidden(true);
    document.documentElement.lastElementChild?.remove();
    await Promise.resolve();
    expect(page.status()).toMatchObject({ backgroundId: null, issue: 'indicator' });
    hidden(false);
    run(acrossTabs());
    hidden(true);
    valid = false;
    clock.advance(100);
    expect(page.status().backgroundId).toBeNull();
    expect(clock.pending.size).toBe(0);
  });
  it('rejects invalid background grants, non-point programs and extra import fields', () => {
    const action = acrossTabs();
    const p = action.profile;
    for (const profile of [
      newProfile('cursor'),
      { ...p, mode: 'macro' as const },
      { ...p, mode: 'sequence' as const },
      { ...p, targets: [...p.targets, newTarget({ kind: 'point', x: 0, y: 0 })] },
      { ...p, targets: [] },
    ]) {
      expect(() => checkCommand(command({ ...action, profile }))).toThrow();
      expect(() => run({ ...action, profile })).toThrow();
      expect(clock.pending.size).toBe(0);
    }
    expect(() => checkCommand(command({ ...action, runId: 'bad' }))).toThrow();
    expect(() =>
      checkCommand(command({ ...action, profile: { ...p, background: true } as typeof p })),
    ).toThrow();
    expect(() => checkReport({ type: 'ended', runId: 0 })).toThrow();
    expect(() =>
      checkView({ tabId: 8, issue: null, status: page.status(), remote: true }),
    ).toThrow();
    expect(() => checkStatus({ ...page.status(), backgroundId: uid() })).toThrow();
  });
  it('invalidates old commands after navigation including BFCache pagehide', () => {
    const before = command(start());
    run(start());
    window.dispatchEvent(new Event('pagehide'));
    expect(() => page.run(before)).toThrow('navigation');
    expect(page.status().stats.state).toBe('IDLE');
    expect(clock.pending.size).toBe(0);
  });
  it('stops if an indicator is removed by a dynamic document', async () => {
    run(start());
    clock.advance(1);
    document.documentElement.lastElementChild?.remove();
    await Promise.resolve();
    expect(page.status().issue).toBe('indicator');
    expect(clock.pending.size).toBe(0);
  });
  it('stops when the page makes the controls invisible', async () => {
    vi.useFakeTimers();
    run(start());
    const overlay = document.documentElement.lastElementChild as HTMLElement;
    overlay.style.opacity = '0';
    await Promise.resolve();
    expect(page.status().issue).toBe('indicator');
    expect(clock.pending.size).toBe(0);
    vi.advanceTimersByTime(50);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('releases the indicator timer if an idle error banner is removed', async () => {
    vi.useFakeTimers();
    target.disabled = true;
    run(start());
    clock.advance(5);
    vi.advanceTimersByTime(50);
    expect(vi.getTimerCount()).toBe(1);
    document.documentElement.lastElementChild?.remove();
    await Promise.resolve();
    vi.advanceTimersByTime(50);
    expect(vi.getTimerCount()).toBe(0);
  });
  it('aborts on context invalidation even during a long wait', () => {
    vi.useFakeTimers();
    const action = start();
    if (action.op === 'start') action.profile.delayMs = 60_000;
    run(action);
    valid = false;
    vi.advanceTimersByTime(1100);
    expect(clock.pending.size).toBe(0);
    expect(() => run(start())).toThrow('disconnected');
  });
  it('retires the entire old session on a disconnected dispatch before the next watchdog tick', () => {
    vi.useFakeTimers();
    run(start());
    clock.advance(10);
    expect(page.status().stats.actions).toBe(1);
    valid = false;
    clock.advance(110);
    vi.advanceTimersByTime(0); // Drain jsdom's pending zero-delay work, well before the 1s health check.
    expect(page.status().stats.actions).toBe(1);
    expect(clock.pending.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(document.documentElement.lastElementChild).toBe(document.body);
    expect(() => run({ op: 'status' })).toThrow('disconnected');
    const before = page.status().documentId;
    window.dispatchEvent(new Event('pagehide'));
    expect(page.status().documentId).toBe(before);
  });
  it('reports the reason for a rejected shortcut start and recovers after a correction', () => {
    const action = start();
    if (action.op === 'start') action.profile.mode = 'sequence';
    expect(() => run(action)).toThrow('empty');
    expect(page.status().issue).toBe('empty');
    expect(clock.pending.size).toBe(0);
    run(start());
    expect(page.status().issue).toBeNull();
    clock.advance(10);
    expect(page.status().stats.actions).toBe(1);
    expect(() => run(start())).toThrow('busy');
    expect(page.status().stats.state).toBe('RUNNING');
  });
  it('never sends on a disabled target and exposes a useful reason', () => {
    target.disabled = true;
    run(start());
    clock.advance(5);
    expect(page.status()).toMatchObject({
      issue: 'blocked',
      stats: { state: 'ERROR', actions: 0 },
    });
    expect(clock.pending.size).toBe(0);
  });
  it('refuses a command that expired in the queue but never a late stop or pause', () => {
    const late = (action: Action) => page.run({ ...command(action), expires: Date.now() - 1 });
    for (const action of [
      start(),
      acrossTabs(),
      { op: 'record', locale: 'es', stamp },
      { op: 'pick', kind: 'point', replace: null, markers: true, locale: 'es', stamp },
    ] satisfies Action[]) {
      expect(() => late(action)).toThrow('cancelled');
      expect(page.status()).toMatchObject({ tool: 'none', issue: null, stats: { state: 'IDLE' } });
      expect(clock.pending.size).toBe(0);
      expect(document.documentElement.lastElementChild).toBe(document.body);
    }
    run(start());
    late({ op: 'pause' });
    expect(() => late({ op: 'resume' })).toThrow('cancelled');
    expect(page.status().stats.state).toBe('PAUSED');
    late({ op: 'stop' });
    expect(page.status().stats.state).toBe('IDLE');
  });
  it('accepts no synthetic recording, picker selections or Escape events', () => {
    run({ op: 'record', locale: 'ca', stamp });
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(page.status()).toMatchObject({ tool: 'record', recorded: 0 });
    expect(() => run({ op: 'finish' })).toThrow('empty');
    run({ op: 'stop' });
    run({ op: 'pick', kind: 'element', replace: null, markers: true, locale: 'es', stamp });
    target.click();
    expect(page.status().tool).toBe('pick');
    hidden(true);
    expect(page.status().tool).toBe('none');
  });
});

describe('runtime validation', () => {
  it('accepts only well-formed status, view and command payloads', () => {
    checkStatus(page.status());
    checkCommand(command(start()));
    checkView({ tabId: 1, status: page.status(), issue: null });
    checkReport({ type: 'picked', stamp, replace: null, spec: { kind: 'cursor' } });
    checkUi({
      type: 'control',
      revision: 42,
      tabId: 2,
      documentId: uid(),
      intent: { op: 'pick', kind: 'point', replace: null, macroId: null },
    });
    for (const revision of [undefined, -1, 0.1, NaN, false, '1'])
      expect(() =>
        checkUi({
          type: 'control',
          tabId: 2,
          documentId: uid(),
          revision,
          intent: { op: 'start' },
        }),
      ).toThrow();
    for (const malformed of [null, undefined, 1, 'bad', [], {}, { type: 'load', extra: 1 }]) {
      for (const check of [checkStatus, checkView, checkReport, checkUi, checkCommand, unwrap])
        expect(() => check(malformed)).toThrow();
    }
    expect(() => checkCommand({ ...command(start()), documentId: null })).toThrow();
    for (const expires of [undefined, null, NaN, -1, '1'])
      expect(() => checkCommand({ ...command(start()), expires })).toThrow();
    checkUi({ type: 'halt' });
    expect(() => checkUi({ type: 'halt', tabId: 1 })).toThrow();
    checkView({ tabId: 1, status: null, issue: 'unresponsive', remote: true });
    for (const issue of [null, 'restricted'])
      expect(() => checkView({ tabId: 1, status: null, issue, remote: true })).toThrow();
    expect(() => checkCommand({ ...command(start()), action: { op: 'script' } })).toThrow();
    expect(() =>
      checkUi({
        type: 'control',
        revision: 0,
        tabId: NaN,
        documentId: uid(),
        intent: { op: 'stop' },
      }),
    ).toThrow();
    expect(() => checkStatus({ ...page.status(), recorded: Infinity })).toThrow();
    expect(() => checkReport({ type: 'badge', value: 'RUN' })).toThrow();
  });
  it('sanitizes thrown values at the boundary', async () => {
    const bad = await respond(() => {
      throw new Error('page content');
    });
    expect(bad).toEqual({ ok: false, error: 'failed' });
    expect(() => unwrap(bad)).toThrow('failed');
    expect(unwrap(await respond(() => 12))).toBe(12);
  });
});
