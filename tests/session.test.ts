// @vitest-environment jsdom
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { newProfile, newTarget, uid } from '../src/core/model';
import type { Macro } from '../src/core/model';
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
import { mouse, press, trusted } from './trusted';
Reflect.deleteProperty(document, 'defaultView');
let page: PageSession;
let clock: FakeClock;
let valid = true;
let target: HTMLButtonElement;
const address = location.href;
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
  history.replaceState(null, '', address);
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
  it('ends the run of a page that has changed its own address as soon as anyone asks', () => {
    const { documentId } = run(start());
    clock.advance(20);
    history.replaceState(null, '', '?next');
    const status = page.run({ ...command({ op: 'status' }), documentId: null });
    expect(status.stats.state).toBe('IDLE');
    expect(status.documentId).not.toBe(documentId);
    expect(clock.pending.size).toBe(0);
  });
  describe('with a link to a fragment', () => {
    // Both browsers announce every such click, also when the address stays.
    const follow = (fragment: string) => {
      history.replaceState(null, '', address + fragment);
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    };
    it('goes on if the fragment is empty or stays the same', () => {
      target.addEventListener('click', () => follow('#'));
      run(start());
      clock.advance(450);
      expect(page.status().stats).toMatchObject({ state: 'RUNNING', actions: 5 });
      run({ op: 'stop' });
      target.getBoundingClientRect = () => new DOMRect(0, 0, 100, 40);
      run({ op: 'record', locale: 'en', stamp });
      press(target, 1000);
      press(target, 9000);
      expect(page.status()).toMatchObject({ tool: 'record', recorded: 2 });
    });
    it('ends if it leads to another part of the page', () => {
      const click = vi.fn(() => follow('#two'));
      target.addEventListener('click', click);
      run(start());
      clock.advance(450);
      expect(click).toHaveBeenCalledOnce();
      expect(page.status()).toMatchObject({ issue: null, stats: { state: 'IDLE' } });
      run(start());
      clock.advance(450);
      expect(page.status().stats).toMatchObject({ state: 'RUNNING', actions: 5 });
      follow('#');
      expect(page.status().stats.state).toBe('IDLE');
    });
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

describe('trusted input inside the page', () => {
  const roots: ShadowRoot[] = [];
  beforeEach(() => {
    // The controls live in a closed tree. Keep each root as it is created.
    const attach = Element.prototype.attachShadow;
    vi.spyOn(Element.prototype, 'attachShadow').mockImplementation(function (this: Element, init) {
      const created = attach.call(this, init);
      roots.push(created);
      return created;
    });
  });
  const host = () => document.documentElement.lastElementChild as HTMLElement;
  const root = () => {
    const last = roots.at(-1);
    if (!last) throw Error('No controls yet');
    return last;
  };
  const label = () => root().querySelector('span')?.textContent;
  const button = (name: string) => {
    const item = Array.from(root().querySelectorAll('button')).find((b) => b.textContent === name);
    if (!item) throw Error('Control missing ' + name);
    return item;
  };
  const pick = (kind: 'point' | 'element' = 'point') =>
    run({ op: 'pick', kind, replace: null, markers: true, locale: 'en', stamp });
  const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  const received = vi.fn();
  const listen = () => {
    received.mockClear();
    for (const { type } of press(document.createElement('i'), 0, 2))
      target.addEventListener(type, (e) => received(e.type));
  };

  it('leaves out a click that it cannot replay and keeps the recording', () => {
    target.getBoundingClientRect = () => new DOMRect(0, 0, 100, 40);
    run({ op: 'record', locale: 'en', stamp });
    trusted(mouse('click'), target);
    expect(label()).toBe('Recording · 1');
    const field = document.createElement('input');
    const embedded = document.createElement('object');
    document.body.append(field, embedded);
    const button = target;
    button.setAttribute('aria-disabled', 'true');
    for (const refused of [button, field, embedded]) {
      target = refused as HTMLButtonElement;
      trusted(mouse('click'), target);
      expect(page.status()).toMatchObject({ tool: 'record', recorded: 1, issue: null });
    }
    target = button;
    target.removeAttribute('aria-disabled');
    trusted(mouse('click'), target);
    expect(page.status().recorded).toBe(2);
  });
  it('records a click whose default action the page has already prevented', () => {
    target.getBoundingClientRect = () => new DOMRect(0, 0, 100, 40);
    run({ op: 'record', locale: 'en', stamp });
    const handled = mouse('click');
    handled.preventDefault();
    trusted(handled, target);
    expect(page.status().recorded).toBe(1);
  });
  it('says when it leaves out a click, until the next one', () => {
    target.getBoundingClientRect = () => new DOMRect(0, 0, 100, 40);
    run({ op: 'record', locale: 'en', stamp });
    target.disabled = true;
    trusted(mouse('click'), target);
    expect(label()).toBe('Recording · 0 · Click skipped');
    target.disabled = false;
    trusted(mouse('click'), target);
    expect(label()).toBe('Recording · 1');
  });
  it('still ends a recording that has lost its extension', () => {
    run({ op: 'record', locale: 'en', stamp });
    valid = false;
    trusted(mouse('click'), target);
    expect(page.status().tool).toBe('none');
  });
  it('keeps both presses of a double click that picks a point away from the page', async () => {
    listen();
    pick();
    press(target, 1000);
    await settle();
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ type: 'picked' }));
    expect(page.status().tool).toBe('none');
    for (const event of press(target, 1200, 2)) expect(event.defaultPrevented).toBe(true);
    expect(received).not.toHaveBeenCalled();
    // A third press can arrive long after the first one.
    press(target, 1600, 3);
    expect(received).not.toHaveBeenCalled();
    press(target, 2600);
    expect(received).toHaveBeenCalledTimes(5);
  });
  it('gives the page every press elsewhere, even right after a pick', () => {
    listen();
    pick();
    press(target, 1000);
    press(target, 1200, 1, { clientX: 60 });
    expect(received).toHaveBeenCalledTimes(5);
    press(target, 1300, 2, { clientX: 60 });
    expect(received).toHaveBeenCalledTimes(11);
  });
  it('keeps a double click on its own controls away from the page below them', () => {
    listen();
    run(start());
    press(button('Detener'), 1000);
    expect(page.status().stats.state).toBe('IDLE');
    press(target, 1180, 2);
    expect(received).not.toHaveBeenCalled();
  });
  it('picks the focused element when the choice comes from the keyboard', () => {
    target.getBoundingClientRect = () => new DOMRect(40, 60, 100, 20);
    pick();
    const enter = trusted(mouse('click', { detail: 0, clientX: 0, clientY: 0 }), target);
    expect(enter.defaultPrevented).toBe(true);
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'picked', spec: { kind: 'point', x: 90, y: 70 } }),
    );
  });
  it('picks and records inside a component as well', async () => {
    const host = document.createElement('x-button');
    const inner = document.createElement('button');
    const icon = document.createElement('i');
    inner.append(icon);
    const root = host.attachShadow({ mode: 'open' });
    root.append(inner);
    Object.defineProperty(root, 'elementsFromPoint', { value: () => [icon, inner, host] });
    host.getBoundingClientRect = () => new DOMRect(0, 0, 400, 400);
    inner.getBoundingClientRect = () => new DOMRect(40, 60, 100, 20);
    target.replaceWith(host);
    target = host as HTMLButtonElement;
    pick();
    // Enter on the control that has the focus inside.
    trusted(mouse('click', { detail: 0, clientX: 0, clientY: 0, composed: true }), inner);
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'picked', spec: { kind: 'point', x: 90, y: 70 } }),
    );
    await settle();
    run({ op: 'record', locale: 'en', stamp });
    trusted(mouse('click', { composed: true }), icon);
    expect(page.status()).toMatchObject({ tool: 'record', recorded: 1 });
  });
  it('does not pick whatever covers the focused element', () => {
    const focused = target;
    focused.getBoundingClientRect = () => new DOMRect(40, 60, 100, 20);
    target = document.createElement('button');
    document.body.append(target);
    pick();
    trusted(mouse('click', { detail: 0, clientX: 0, clientY: 0 }), focused);
    expect(page.status()).toMatchObject({ tool: 'none', issue: 'blocked' });
    expect(notify).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'picked' }));
  });
  it('leaves no marker behind when a click makes the page navigate', () => {
    target.addEventListener('click', () => {
      if (clock.time > 150) {
        history.replaceState(null, '', '?next');
        window.dispatchEvent(new Event('popstate'));
      }
    });
    run(start());
    clock.advance(400);
    expect(page.status().stats).toMatchObject({ state: 'IDLE', actions: 2 });
    expect(document.documentElement.lastElementChild?.localName).toBe('body');
  });
  it('moves its controls away from a target instead of stopping', () => {
    const node = target;
    Object.defineProperty(document, 'elementFromPoint', {
      configurable: true,
      value: () => (host() !== document.body && host().style.top === 'auto' ? host() : node),
    });
    run(start());
    clock.advance(250);
    expect(page.status()).toMatchObject({ issue: null, stats: { state: 'RUNNING', actions: 3 } });
    expect(host().style.top).toBe('14px');
    // The user can still put them back. The next click moves them again.
    press(button('↕'), 1000);
    expect(host().style.top).toBe('auto');
    clock.advance(100);
    expect(page.status().stats.actions).toBe(4);
    expect(host().style.top).toBe('14px');
  });
  describe('below a modal dialog of the page', () => {
    // The browser makes everything outside the dialog inert and reports a
    // press on the controls as one on the dialog.
    let dialog: HTMLDialogElement;
    const layout = () => {
      const bar = root().querySelector('section');
      if (!bar) throw Error('No controls');
      bar.getBoundingClientRect = () => new DOMRect(0, 0, 300, 50);
      bar.querySelectorAll('button').forEach((b, i) => {
        b.getBoundingClientRect = () => new DOMRect(100 + i * 60, 5, 50, 40);
      });
    };
    const at = (x: number) => ({ clientX: x, clientY: 20 });
    beforeEach(() => {
      dialog = document.createElement('dialog');
      vi.spyOn(dialog, 'matches').mockImplementation((selector: string) => selector === ':modal');
      document.body.append(dialog);
      received.mockClear();
      dialog.addEventListener('click', () => received('click'));
      dialog.addEventListener('pointerdown', () => received('pointerdown'));
    });

    it('still obeys its own Stop and hides that press from the page', () => {
      run(start());
      layout();
      press(dialog, 1000, 1, at(20));
      expect(page.status().stats.state).toBe('RUNNING');
      press(dialog, 2000, 1, at(170));
      expect(page.status().stats.state).toBe('IDLE');
      expect(received).not.toHaveBeenCalled();
      press(dialog, 4000, 1, at(170));
      expect(received).toHaveBeenCalledTimes(2);
    });
    it('saves a recording instead of recording that press', () => {
      target.getBoundingClientRect = () => new DOMRect(0, 0, 100, 40);
      run({ op: 'record', locale: 'en', stamp });
      layout();
      press(dialog, 500, 1, at(110));
      expect(page.status()).toMatchObject({ tool: 'record', recorded: 0, issue: null });
      trusted(mouse('click', { clientY: 80 }), target);
      press(dialog, 1000, 1, at(110));
      expect(page.status().tool).toBe('saving');
      const sent = notify.mock.calls.flat() as unknown as { type: string; macro?: Macro }[];
      expect(sent.find(({ type }) => type === 'recorded')?.macro?.steps).toHaveLength(1);
    });
    it('leaves a press alone if a page element is merely above the controls', () => {
      vi.spyOn(dialog, 'matches').mockReturnValue(false);
      run(start());
      layout();
      press(dialog, 1000, 1, at(170));
      expect(page.status().stats.state).toBe('RUNNING');
      expect(received).toHaveBeenCalledTimes(2);
    });
  });
  it('keeps the keyboard position when Pause becomes Resume and ignores a held key', () => {
    run(start());
    const pause = button('Pausar');
    pause.focus();
    trusted(mouse('click', { detail: 0 }), pause);
    expect(page.status().stats.state).toBe('PAUSED');
    expect(root().activeElement).toBe(button('Reanudar'));
    const held = (repeat: boolean) =>
      trusted(
        new KeyboardEvent('keydown', { key: 'Enter', repeat, bubbles: true, cancelable: true }),
        button('Reanudar'),
      ).defaultPrevented;
    expect(held(true)).toBe(true);
    expect(held(false)).toBe(false);
  });
});

describe('a run that follows the pointer', () => {
  const places: number[] = [];
  const follow = (delayMs = 0): Action => ({
    op: 'start',
    profile: { ...newProfile('A'), delayMs },
    locale: 'en',
  });
  const move = (clientX: number, node: EventTarget = target) =>
    trusted(mouse('pointermove', { clientX }), node);
  const out = (relatedTarget: EventTarget | null, init: object = {}) =>
    trusted(Object.assign(mouse('pointerout', { relatedTarget }), init), target);
  const waiting = () => page.status().stats.awaiting;
  beforeEach(() => {
    places.length = 0;
    target.addEventListener('click', (e) => places.push(e.clientX));
  });

  it('begins where the pointer comes to rest, not on the way there', () => {
    run(follow());
    for (let x = 100; x <= 500; x += 50) {
      move(x);
      clock.advance(100);
    }
    expect(waiting()).toBe(true);
    // A hand is never perfectly still.
    for (const x of [502, 499, 501]) {
      move(x);
      clock.advance(70);
    }
    expect(waiting()).toBe(false);
    clock.advance(200);
    expect(places.length).toBeGreaterThan(1);
    expect(new Set(places)).toEqual(new Set([501]));
    // From here on it follows.
    move(300);
    clock.advance(100);
    expect(places.at(-1)).toBe(300);
  });
  it('counts a start delay from there', () => {
    run(follow(1000));
    clock.advance(5000);
    move(100);
    clock.advance(300);
    expect(page.status().stats).toMatchObject({ awaiting: false, remainingDelayMs: 1000 });
    clock.advance(1000);
    expect(places).toEqual([100]);
  });
  it('does not return to the place where the pointer has left the page', () => {
    move(100);
    out(document.body);
    // A finger always leaves the page after a touch.
    out(null, { pointerType: 'touch' });
    run(follow());
    clock.advance(0);
    expect(places).toEqual([100]);
    // It keeps the last place while it runs, as the guide says.
    out(null);
    clock.advance(100);
    expect(places).toEqual([100, 100]);
    run({ op: 'stop' });
    run(follow());
    clock.advance(2000);
    expect(waiting()).toBe(true);
    move(300);
    out(null);
    clock.advance(2000);
    expect(waiting()).toBe(true);
    move(200);
    clock.advance(300);
    expect(places).toEqual([100, 100, 200]);
  });
  it('waits after a press on its own controls as well', () => {
    move(100);
    run(follow());
    clock.advance(0);
    const controls = document.documentElement.lastElementChild as HTMLElement;
    move(900, controls);
    run({ op: 'pause' });
    run({ op: 'resume' });
    clock.advance(1000);
    expect(waiting()).toBe(true);
    expect(places).toEqual([100]);
    move(200);
    clock.advance(300);
    expect(waiting()).toBe(false);
    // The rest of the interval that the pause has interrupted.
    clock.advance(100);
    expect(places).toEqual([100, 200]);
    // The shortcut needs no travel, and other targets need no pointer.
    run({ op: 'pause' });
    run({ op: 'resume' });
    expect(waiting()).toBe(false);
    run({ op: 'stop' });
    out(null);
    run(start());
    run({ op: 'pause' });
    run({ op: 'resume' });
    expect(waiting()).toBe(false);
  });
  it('leaves no timer behind', () => {
    run(follow());
    move(100);
    expect(clock.pending.size).toBe(1);
    run({ op: 'stop' });
    expect(clock.pending.size).toBe(0);
  });
});

describe('a page that is about to leave', () => {
  let navigation: EventTarget;
  beforeEach(() => {
    navigation = new EventTarget();
    Object.defineProperty(window, 'navigation', { configurable: true, value: navigation });
    page.dispose();
    page = new PageSession({ valid: () => valid, notify }, clock);
    page.bind();
  });
  afterEach(() => {
    Reflect.deleteProperty(window, 'navigation');
    vi.unstubAllEnvs();
  });
  const leave = (about: object = {}) =>
    trusted(
      Object.assign(new Event('navigate', { cancelable: true }), {
        destination: { sameDocument: false },
        downloadRequest: null,
        ...about,
      }),
      navigation,
    );

  // The old document stays until the destination answers.
  it('ends the run with the click that follows a link', async () => {
    const click = vi.fn(() => void leave());
    target.addEventListener('click', click);
    run(start());
    clock.advance(0);
    await Promise.resolve();
    clock.advance(1000);
    expect(click).toHaveBeenCalledOnce();
    expect(page.status()).toMatchObject({ issue: null, stats: { state: 'IDLE', actions: 1 } });
    expect(clock.pending.size).toBe(0);
  });
  it('goes on if the page stays, whatever the reason', async () => {
    run(start());
    leave({ destination: { sameDocument: true } });
    leave({ downloadRequest: '' });
    navigation.dispatchEvent(
      Object.assign(new Event('navigate'), { destination: {}, downloadRequest: null }),
    );
    // A listener of the page may cancel it after ours has run.
    const cancelled = leave();
    cancelled.preventDefault();
    await Promise.resolve();
    expect(page.status().stats.state).toBe('RUNNING');
    // An application may show the destination itself.
    leave();
    Object.assign(navigation, { transition: {} });
    await Promise.resolve();
    expect(page.status().stats.state).toBe('RUNNING');
  });
  it('waits for the new document before it gives up a recording', async () => {
    run({ op: 'record', locale: 'en', stamp });
    leave();
    await Promise.resolve();
    expect(page.status().tool).toBe('record');
  });
  it('leaves this to the background in Firefox, which hears of it in time', async () => {
    vi.stubEnv('FIREFOX', 'true');
    page.dispose();
    page = new PageSession({ valid: () => valid, notify }, clock);
    page.bind();
    run(start());
    leave();
    await Promise.resolve();
    expect(page.status().stats.state).toBe('RUNNING');
  });
});

describe('after the page has blocked its own thread', () => {
  // The browser hides controls that nobody renews. It also does so while a
  // stuck page keeps the session from its turn.
  let layer: { currentTime: number; readonly playState: string; cancel: () => void };
  beforeEach(() => {
    layer = {
      currentTime: 0,
      get playState() {
        return this.currentTime < 2801 ? 'running' : 'finished';
      },
      cancel: () => {},
    };
    Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: () => layer });
  });
  afterEach(() => {
    Reflect.deleteProperty(Element.prototype, 'animate');
  });
  it('shows the controls again and keeps clicking', () => {
    run(start());
    clock.advance(150);
    layer.currentTime = 6000;
    clock.advance(200);
    expect(page.status()).toMatchObject({ issue: null, stats: { state: 'RUNNING', actions: 4 } });
    expect(layer.playState).toBe('running');
  });
  it('keeps a recording and the choice of a target', () => {
    target.getBoundingClientRect = () => new DOMRect(0, 0, 100, 40);
    run({ op: 'record', locale: 'en', stamp });
    press(target, 1000);
    layer.currentTime = 6000;
    press(target, 9000);
    expect(page.status()).toMatchObject({ issue: null, tool: 'record', recorded: 2 });
    run({ op: 'stop' });
    layer.currentTime = 0;
    run({ op: 'pick', locale: 'en', kind: 'point', stamp, replace: null, markers: false });
    layer.currentTime = 6000;
    press(target, 20000);
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ type: 'picked' }));
  });
  it('still stops when the controls cannot be shown again', () => {
    run(start());
    clock.advance(150);
    Object.defineProperty(layer, 'playState', { value: 'finished' });
    clock.advance(200);
    expect(page.status()).toMatchObject({ issue: 'indicator', stats: { state: 'ERROR' } });
    expect(clock.pending.size).toBe(0);
  });
});

describe('full screen', () => {
  const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
  const calls: string[] = [];
  const screen = (element: Element | null) => {
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: element });
    trusted(new Event('fullscreenchange', { bubbles: true }), document);
  };
  beforeEach(() => {
    calls.length = 0;
    proto.showPopover = () => calls.push('show');
    proto.hidePopover = () => calls.push('hide');
  });
  afterEach(() => {
    screen(null);
    delete proto.showPopover;
    delete proto.hidePopover;
  });

  it('keeps the controls in the top layer above an element that enters it later', () => {
    run(start());
    expect(document.documentElement.lastElementChild?.getAttribute('popover')).toBe('manual');
    expect(calls).toEqual(['show']);
    screen(target);
    expect(calls).toEqual(['show', 'hide', 'show']);
    expect(page.status().stats.state).toBe('RUNNING');
  });
  it('returns above a dialog that the page opens later, and only then', async () => {
    const dialog = document.createElement('dialog');
    const details = document.createElement('details');
    document.body.append(dialog, details);
    run(start());
    details.open = true;
    await Promise.resolve();
    expect(calls).toEqual(['show']);
    dialog.setAttribute('open', '');
    await Promise.resolve();
    expect(calls).toEqual(['show', 'hide', 'show']);
    run({ op: 'stop' });
    dialog.removeAttribute('open');
    await Promise.resolve();
    expect(calls).toHaveLength(3);
  });
  it('still shows the controls when the page or an old browser refuses the top layer', () => {
    proto.showPopover = () => {
      throw Error('refused');
    };
    proto.hidePopover = proto.showPopover;
    run(start());
    screen(target);
    expect(page.status()).toMatchObject({ issue: null, stats: { state: 'RUNNING' } });
    expect(document.documentElement.lastElementChild?.localName).toBe('div');
  });
  it('stops when the browser spends Escape on leaving full screen', () => {
    run(start());
    screen(target);
    document.dispatchEvent(new Event('fullscreenchange'));
    expect(page.status().stats.state).toBe('RUNNING');
    screen(null);
    expect(page.status()).toMatchObject({ issue: null, stats: { state: 'IDLE' } });
    expect(clock.pending.size).toBe(0);
  });
  it('does not end a paused run, a recording or an authorized Across tabs run', () => {
    run(start());
    run({ op: 'pause' });
    screen(target);
    screen(null);
    expect(page.status().stats.state).toBe('PAUSED');
    run({ op: 'stop' });
    run({ op: 'record', locale: 'en', stamp });
    screen(target);
    screen(null);
    expect(page.status().tool).toBe('record');
    run({ op: 'stop' });
    run(acrossTabs());
    screen(target);
    screen(null);
    expect(page.status().stats.state).toBe('RUNNING');
  });
  it('stops if the page takes the controls out of the top layer', async () => {
    run(start());
    document.documentElement.lastElementChild?.removeAttribute('popover');
    await Promise.resolve();
    expect(page.status().issue).toBe('indicator');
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
