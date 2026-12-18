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
const command = (action: Action): Command => ({
  action,
  channel: 'page',
  documentId: page.status().documentId,
  id: uid(),
});
const run = (action: Action) => page.run(command(action));
const stamp = { revision: 0, profileId: uid(), macroId: null };
function hidden(isHidden: boolean) {
  Object.defineProperty(document, 'hidden', { value: isHidden, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}
beforeEach(() => {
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
