import { beforeEach, describe, it, expect, vi } from 'vitest';
import { env, reset, message, browser, uiSender } from './webextension';
import {
  control,
  library,
  saveEdit,
  openTab,
  report,
  shortcuts,
  openShortcuts,
} from '../src/platform/browser';
import { coordinate } from '../src/platform/coordinator';
import { uid } from '../src/core/model';
import type { Intent, Report } from '../src/platform/protocol';

vi.mock('wxt/browser', async () => ({ browser: (await import('./webextension')).browser }));
coordinate();
beforeEach(reset);
const run = (intent: Intent, revision = env.data.revision) =>
  control(8, env.status.documentId, revision, intent);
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
});
