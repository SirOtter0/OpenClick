import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { env, reset, message, browser, uiSender } from './webextension';
import {
  control,
  halt,
  library,
  saveEdit,
  openTab,
  report,
  shortcuts,
  openShortcuts,
} from '../src/platform/browser';
import { coordinate } from '../src/platform/coordinator';
import { uid, getActive, newTarget } from '../src/core/model';
import type { Intent, Report } from '../src/platform/protocol';

vi.mock('wxt/browser', async () => ({ browser: (await import('./webextension')).browser }));
coordinate();
beforeEach(reset);
afterEach(() => {
  vi.unstubAllEnvs();
});
const run = (intent: Intent, revision = env.data.revision) =>
  control(8, env.status.documentId, revision, intent);
function pickPoint() {
  getActive(env.data).targets = [newTarget({ kind: 'point', x: 20, y: 31 })];
}
const viewer = {
  id: browser.runtime.id,
  tab: { id: 8 },
  frameId: 0,
  url: 'https://example.invalid/',
};
const fire = (body: Report) => message({ channel: 'report', body }, viewer);

describe('extension coordinator', () => {
  it('serializes competing installs and reuses a single top-frame receiver', async () => {
    env.installed = false;
    const [a, b] = await Promise.all([openTab(), openTab()]);
    expect(a).toEqual(b);
    expect(a.status?.documentId).toBe(env.status.documentId);
    expect(browser.scripting.executeScript).toHaveBeenCalledExactlyOnceWith({
      target: { tabId: 8, frameIds: [0] },
      injectImmediately: true,
      files: ['/engine.js'],
    });
    await openTab();
    expect(browser.scripting.executeScript).toHaveBeenCalledOnce();
  });
  it('reports restricted surfaces without granting host access or starting', async () => {
    env.installed = false;
    browser.scripting.executeScript.mockRejectedValueOnce(Error());
    expect(await openTab()).toEqual({ tabId: 8, status: null, issue: 'restricted' });
    expect(env.frames).toHaveLength(0);
  });
  it('handles a resolved injection with no receiver on a restricted Firefox document', async () => {
    env.installed = false;
    browser.scripting.executeScript.mockResolvedValueOnce([{}]);
    expect(await openTab()).toEqual({ tabId: 8, status: null, issue: 'restricted' });
    expect(env.frames).toHaveLength(0);
  });
  it('rejects sender ID, wrong view, foreign frame, malformed payload and disconnection', async () => {
    const request = { channel: 'ui', body: { type: 'load' } };
    for (const sender of [viewer, {}, { ...uiSender, id: 'fake' }]) {
      expect(await message(request, sender)).toEqual({ ok: false, error: 'restricted' });
    }
    expect(
      await message(
        { channel: 'report', body: { type: 'badge', value: 'on' } },
        { ...viewer, frameId: 1 },
      ),
    ).toEqual({ ok: false, error: 'restricted' });
    expect(await message({ channel: 'ui', body: { type: 'start' } })).toMatchObject({
      ok: false,
      error: 'invalid',
    });
    await expect(report({ type: 'badge', value: 'rec' })).rejects.toThrow('restricted');
    browser.runtime.sendMessage.mockRejectedValueOnce(Error('port closed'));
    await expect(openTab()).rejects.toThrow('disconnected');
  });
  it('validates edit identities, rejected continuations and acknowledgements', async () => {
    const id = uid();
    const save = { type: 'save', data: env.data, id, after: null };
    for (const patch of [{ id: 'bad' }, { after: 1 }, { after: id }, { extra: true }])
      expect(await message({ channel: 'ui', body: { ...save, ...patch } })).toEqual({
        ok: false,
        error: 'invalid',
      });
    browser.storage.local.set.mockRejectedValueOnce(Error('quota'));
    await expect(saveEdit(env.data, id, null)).rejects.toThrow('storage');
    await expect(saveEdit(env.data, uid(), id)).rejects.toThrow('conflict');
    expect(env.data.revision).toBe(0);
    browser.runtime.sendMessage.mockResolvedValueOnce({ ok: true, value: 0 });
    await expect(saveEdit(env.data, uid(), null)).rejects.toThrow('range');
  });
  it('does not execute a different revision than the one the user approved', async () => {
    const data = await library({ type: 'load' });
    await saveEdit({ ...data, language: 'es' }, uid(), null);
    for (const op of ['start', 'record'] as const)
      await expect(run({ op }, data.revision)).rejects.toThrow('conflict');
    expect(env.frames).toHaveLength(0);
    await run({ op: 'start' });
    expect(env.frames[0]?.action).toMatchObject({
      op: 'start',
      locale: 'es',
      profile: { name: 'Run', macros: [] },
    });
    await run({ op: 'pause' }, 0);
    await run({ op: 'resume' }, 0);
    await run({ op: 'stop' }, 0);
    expect(env.status.stats.state).toBe('IDLE');
  });
  it('ignores unrelated tab updates and forgets a tab after removal', async () => {
    const changed = browser.tabs.onUpdated.get();
    changed(53, { status: 'loading' });
    expect(browser.tabs.sendMessage).not.toHaveBeenCalled();
    expect(browser.action.setBadgeText).not.toHaveBeenCalled();
    await run({ op: 'start' });
    browser.tabs.onRemoved.get()(8);
    changed(8, { status: 'loading' });
    expect(browser.tabs.sendMessage).toHaveBeenCalledOnce();
    expect(browser.action.setBadgeText).not.toHaveBeenCalled();
  });
  it('lets a stop overtake a pending start and revokes start on navigation', async () => {
    vi.stubEnv('FIREFOX', 'true');
    for (const cancel of ['stop', 'navigation']) {
      let finishRead: () => void = () => {
        throw Error('read pending');
      };
      const read = new Promise<{ library: typeof env.data }>((resolve) => {
        finishRead = () => resolve({ library: env.data });
      });
      browser.storage.local.get.mockReturnValueOnce(read);
      const started = run({ op: 'start' });
      if (cancel === 'stop') await run({ op: 'stop' });
      else browser.tabs.onUpdated.get()(8, { status: 'loading' });
      finishRead();
      await expect(started).rejects.toThrow('cancelled');
    }
    expect(env.frames.map((f) => f.action.op)).toEqual(['stop', 'clear']);
    browser.tabs.onRemoved.get()(8);
  });
  it('refuses a stale document, missing replacement, inactive tab and missing receiver', async () => {
    await expect(
      run({ op: 'pick', kind: 'element', macroId: null, replace: uid() }),
    ).rejects.toThrow('conflict');
    env.active = 13;
    await expect(run({ op: 'start' })).rejects.toThrow('inactive');
    await expect(run({ op: 'resume' })).rejects.toThrow('inactive');
    env.active = 8;
    await expect(control(8, uid(), 0, { op: 'status' })).rejects.toThrow('navigation');
    env.installed = false;
    await expect(run({ op: 'status' })).rejects.toThrow('disconnected');
  });
  it('applies a selection once with the approved profile and revision', async () => {
    await run({ op: 'pick', kind: 'point', replace: null, macroId: null });
    const action = env.frames[0]?.action;
    if (action?.op !== 'pick') throw Error('picker was not installed');
    const picked: Report = {
      type: 'picked',
      stamp: action.stamp,
      spec: { kind: 'point', x: 10, y: 15 },
      replace: null,
    };
    expect(await fire(picked)).toEqual({ ok: true, value: null });
    expect(await fire(picked)).toEqual({ ok: false, error: 'conflict' });
    expect(env.data.profiles[0]?.targets.length).toBe(2);
    await run({ op: 'record' });
    const rec = env.frames.at(-1)?.action;
    if (rec?.op !== 'record') throw Error('recorder was not installed');
    expect(
      await fire({
        type: 'recorded',
        stamp: rec.stamp,
        macro: { id: uid(), name: 'Recorder', targets: [], steps: [], loops: 1 },
      }),
    ).toEqual({ ok: true, value: null });
    expect(env.data.profiles[0]?.mode).toBe('macro');
  });
  it('uses the browser shortcuts interface and wakes a sleeping coordinator', async () => {
    expect(await shortcuts()).toHaveLength(2);
    await openShortcuts();
    expect(browser.tabs.create).toHaveBeenCalledWith({ url: 'chrome://extensions/shortcuts' });
    const key = browser.commands.onCommand.get();
    for (const [command, action] of [
      ['toggle', 'start'],
      ['toggle', 'pause'],
      ['toggle', 'resume'],
      ['stop', 'stop'],
      ['pick', 'pick'],
    ] as const) {
      key(command, { id: 8 });
      await vi.waitFor(() => expect(env.frames.at(-1)?.action.op).toBe(action));
    }
    await fire({ type: 'badge', value: 'on' });
    expect(browser.action.setBadgeText).toHaveBeenCalledWith({ tabId: 8, text: 'ON' });
  });
  it('reserves one opted-in document, routes the remote popup without injection, and releases on completion', async () => {
    pickPoint();
    const started = await run({ op: 'background' });
    const runId = started.backgroundId;
    if (!runId) throw Error('missing registration');
    expect(runId).toMatch(/^[a-f0-9]{24}$/);
    expect(env.session.backgroundRun).toEqual({
      tabId: 8,
      documentId: env.status.documentId,
      runId,
    });
    expect(browser.action.setBadgeText).toHaveBeenCalledWith({ text: 'BG' });
    await expect(run({ op: 'background' })).rejects.toThrow('busy');
    env.active = 13;
    expect(await openTab()).toMatchObject({ remote: true, tabId: 8, status: started });
    expect(browser.scripting.executeScript).not.toHaveBeenCalled();
    await fire({ type: 'ended', runId: uid() });
    expect(env.session.backgroundRun).toBeDefined();
    await fire({ type: 'ended', runId });
    expect(env.session).toEqual({});
    expect(browser.action.setBadgeText).toHaveBeenCalledWith({ text: '' });
  });
  it('keeps the normal shortcut local but routes the emergency stop across tabs', async () => {
    pickPoint();
    const { backgroundId } = await run({ op: 'background' });
    env.active = 17;
    browser.commands.onCommand.get()('stop', { id: 17 });
    await vi.waitFor(() => expect(env.session).toEqual({}));
    expect(env.frames.at(-1)?.action).toEqual({ op: 'stopBackground', runId: backgroundId });
    expect(env.status.stats.state).toBe('IDLE');
    expect(browser.scripting.executeScript).not.toHaveBeenCalled();
  });
  it('fails closed on a stale revision, a cursor, an inactive source or unavailable session storage', async () => {
    await expect(run({ op: 'background' }, 9)).rejects.toThrow('conflict');
    await expect(run({ op: 'background' })).rejects.toThrow('invalid');
    pickPoint();
    env.active = 11;
    await expect(run({ op: 'background' })).rejects.toThrow('inactive');
    env.active = 8;
    browser.storage.session.set.mockRejectedValueOnce(Error());
    await expect(run({ op: 'background' })).rejects.toThrow();
    expect(env.frames).toHaveLength(0);
    expect(env.session).toEqual({});
  });
  it('does not send a pending background start after a stop in a different tab', async () => {
    pickPoint();
    let acknowledge = () => {};
    const pending = new Promise<void>((resolve) => {
      acknowledge = resolve;
    });
    browser.storage.session.set.mockImplementationOnce(async (data) => {
      Object.assign(env.session, data);
      await pending;
    });
    const starting = run({ op: 'background' });
    await vi.waitFor(() => expect(env.session.backgroundRun).toBeDefined());
    browser.commands.onCommand.get()('stop', { id: 19 });
    acknowledge();
    await expect(starting).rejects.toThrow('cancelled');
    expect(env.frames.some((f) => f.action.op === 'background')).toBe(false);
    expect(env.session).toEqual({});
  });
  it('reconciles an obsolete route and clears the browser badge on tab close', async () => {
    env.session.backgroundRun = { tabId: 8, documentId: uid(), runId: uid() };
    expect((await openTab()).remote).toBeUndefined();
    expect(env.session).toEqual({});
    pickPoint();
    await run({ op: 'background' });
    browser.tabs.onRemoved.get()(8);
    await vi.waitFor(() => expect(env.session).toEqual({}));
    expect(browser.action.setBadgeText).toHaveBeenCalledWith({ text: '' });
  });
  it('refuses to toggle or pick on another site while the opted-in session is active', async () => {
    pickPoint();
    await run({ op: 'background' });
    env.active = 13;
    for (const command of ['toggle', 'pick']) browser.commands.onCommand.get()(command, { id: 13 });
    // The following read is ordered after the two shortcut queries.
    expect((await openTab()).remote).toBe(true);
    expect(browser.scripting.executeScript).not.toHaveBeenCalled();
    expect(env.frames.filter((f) => f.action.op !== 'status').map((f) => f.action.op)).toEqual([
      'background',
    ]);
    await run({ op: 'stopBackground', runId: env.status.backgroundId ?? '' });
  });
  it('rejects a stale popup stop and cancels any registered run on tab navigation', async () => {
    vi.stubEnv('FIREFOX', 'true');
    pickPoint();
    const { backgroundId } = await run({ op: 'background' });
    await run({ op: 'stopBackground', runId: uid() });
    expect(env.status.backgroundId).toBe(backgroundId);
    expect(env.session.backgroundRun).toBeDefined();
    browser.tabs.onUpdated.get()(8, { status: 'loading' });
    await vi.waitFor(() => expect(env.session).toEqual({}));
    expect(env.status.stats.state).toBe('IDLE');
    expect(browser.action.setBadgeText).toHaveBeenCalledWith({ text: '' });
  });
  it('revokes an unacknowledged start with the correct run ID', async () => {
    pickPoint();
    browser.tabs.sendMessage.mockRejectedValueOnce(Error('lost acknowledgement'));
    await expect(run({ op: 'background' })).rejects.toThrow('disconnected');
    const sent = browser.tabs.sendMessage.mock.calls.map((call) => call[1].action);
    const first = sent[0];
    if (first?.op !== 'background') throw Error('missing start');
    expect(sent[1]).toEqual({ op: 'stopBackground', runId: first.runId });
    expect(env.session).toEqual({});
  });
});

describe('a tab that reports loading', () => {
  const loading = (changes = {}) =>
    browser.tabs.onUpdated.get()(8, { status: 'loading', ...changes });
  const sent = () => env.frames.map((f) => f.action.op).filter((op) => op !== 'status');
  const settled = () => new Promise((resolve) => setTimeout(resolve, 20));
  afterEach(() => {
    browser.tabs.onRemoved.get()(8);
  });

  // Chromium does so for a frame that navigates and for history.replaceState.
  // It can even add the address that the page has had all along.
  it('keeps every session while its document is still there', async () => {
    await run({ op: 'start' });
    loading({ url: 'https://example.invalid/' });
    await settled();
    expect(env.status.stats.state).toBe('RUNNING');
    pickPoint();
    await run({ op: 'background' });
    loading();
    await settled();
    expect(sent()).toEqual(['start', 'background']);
    expect(env.session.backgroundRun).toBeDefined();
    expect(browser.action.setBadgeText.mock.calls).toEqual([[{ text: 'BG' }]]);
  });
  it('does not take a page that is only slow for one that is gone', async () => {
    vi.useFakeTimers();
    try {
      pickPoint();
      await run({ op: 'background' });
      env.blocked = true;
      loading();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(sent()).toEqual(['background']);
      expect(env.session.backgroundRun).toBeDefined();
    } finally {
      vi.useRealTimers();
    }
  });
  it('lets a start go on that was waiting when a frame navigated', async () => {
    const started = run({ op: 'start' });
    loading();
    expect((await started).stats.state).toBe('RUNNING');
  });
  it('forgets the sessions of a document that is gone', async () => {
    pickPoint();
    await run({ op: 'background' });
    env.installed = false;
    loading();
    await vi.waitFor(() => {
      expect(env.session).toEqual({});
      expect(browser.action.setBadgeText).toHaveBeenCalledWith({ tabId: 8, text: null });
    });
  });
  it('ends a session at once in Firefox, which reports the start of a navigation', async () => {
    vi.stubEnv('FIREFOX', 'true');
    await run({ op: 'start' });
    // This is no start. A route inside the page may look like it.
    browser.tabs.onUpdated.get()(8, { status: 'complete', url: 'https://example.invalid/' });
    await settled();
    expect(env.status.stats.state).toBe('RUNNING');
    loading();
    await vi.waitFor(() => expect(env.status.stats.state).toBe('IDLE'));
    expect(sent()).toEqual(['start', 'clear']);
  });
});

describe('a page that does not answer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(async () => {
    await vi.advanceTimersByTimeAsync(10_000);
    vi.useRealTimers();
  });
  // Resolve or reject only after the longest wait the popup may ever see.
  async function settled<T>(work: Promise<T>) {
    const outcome = work.catch((error: unknown) => error);
    await vi.advanceTimersByTimeAsync(3000);
    return outcome;
  }

  it('bounds the first query and the injection so the popup can still open', async () => {
    env.blocked = true;
    expect(await settled(openTab())).toEqual({ tabId: 8, status: null, issue: 'unresponsive' });
    expect(browser.scripting.executeScript).not.toHaveBeenCalled();
    env.installed = false;
    expect(await settled(openTab())).toEqual({ tabId: 8, status: null, issue: 'unresponsive' });
    expect(browser.scripting.executeScript).toHaveBeenCalledOnce();
    env.blocked = false;
    expect(await openTab()).toMatchObject({ issue: null, status: env.status });
  });
  it('explains a grant refused by a document that is still loading', async () => {
    env.installed = false;
    browser.scripting.executeScript.mockRejectedValueOnce(Error('no access yet'));
    browser.tabs.query.mockResolvedValue([{ id: 8, status: 'loading' }]);
    try {
      expect(await openTab()).toEqual({ tabId: 8, status: null, issue: 'loading' });
    } finally {
      browser.tabs.query.mockImplementation(async () => [{ id: env.active }]);
    }
  });
  it('expires a command before its own wait ends, so a late page cannot begin it', async () => {
    const sent = Date.now();
    await run({ op: 'start' });
    const expires = env.frames[0]?.expires ?? 0;
    expect(expires).toBeGreaterThan(sent + 1000);
    expect(expires).toBeLessThan(sent + 3000);
    env.blocked = true;
    expect(await settled(run({ op: 'resume' }))).toMatchObject({ code: 'unresponsive' });
  });
  it('keeps a blocked remote run listed and never reports it as ended', async () => {
    pickPoint();
    await run({ op: 'background' });
    env.active = 13;
    env.blocked = true;
    expect(await settled(openTab())).toEqual({
      tabId: 8,
      status: null,
      issue: 'unresponsive',
      remote: true,
    });
    expect(env.session.backgroundRun).toBeDefined();
    // Another run cannot replace one whose fate is unknown.
    env.active = 8;
    expect(await settled(run({ op: 'background' }))).toMatchObject({ code: 'busy' });
    env.blocked = false;
    env.active = 13;
    expect(await openTab()).toMatchObject({ remote: true, issue: null });
  });
  it('queues the emergency stop in both tabs and keeps the run until the page confirms', async () => {
    pickPoint();
    const { backgroundId } = await run({ op: 'background' });
    env.active = 13;
    env.blocked = true;
    expect(await settled(halt())).toMatchObject({ code: 'unresponsive' });
    expect(env.frames.at(-1)?.action).toEqual({ op: 'stopBackground', runId: backgroundId });
    expect(env.session.backgroundRun).toBeDefined();
    env.blocked = false;
    await halt();
    expect(env.status.stats.state).toBe('IDLE');
    expect(env.session).toEqual({});
  });
  it('releases a run whose tab is navigating even if the old page is stuck', async () => {
    vi.stubEnv('FIREFOX', 'true');
    pickPoint();
    await run({ op: 'background' });
    env.blocked = true;
    browser.tabs.onUpdated.get()(8, { status: 'loading' });
    await vi.advanceTimersByTimeAsync(3000);
    expect(env.session).toEqual({});
    expect(browser.action.setBadgeText).toHaveBeenCalledWith({ text: '' });
  });
  it('stops the page of the active tab when the popup never learned its document', async () => {
    await run({ op: 'start' });
    env.blocked = true;
    expect(await settled(halt())).toMatchObject({ code: 'unresponsive' });
    expect(env.frames.at(-1)).toMatchObject({ documentId: null, action: { op: 'stop' } });
    expect(browser.action.setBadgeText).not.toHaveBeenCalledWith({ tabId: 8, text: null });
  });
});
