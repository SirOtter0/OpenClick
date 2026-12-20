// @vitest-environment jsdom
import { beforeEach, describe, it, expect, vi } from 'vitest';
import { browser, env, reset, message, uiSender } from './webextension';
import { getActive, LIMITS, newProfile, newTarget, uid } from '../src/core/model';
import { encodeProfile } from '../src/core/library';
import { coordinate } from '../src/platform/coordinator';
import { importPreferences, importProfile } from '../src/platform/browser';
import { startImport } from '../src/ui/importer';

vi.mock('wxt/browser', async () => ({ browser: (await import('./webextension')).browser }));
coordinate();
const sender = {
  ...uiSender,
  url: browser.runtime.getURL('/import.html'),
  tab: { id: 42 },
  frameId: 0,
};
const request = (body: unknown) => message({ channel: 'transfer', body }, sender);
const settle = () => new Promise<void>((r) => setTimeout(r, 0));
const root = document.createElement('main');
function find<T extends HTMLElement = HTMLButtonElement>(selector: string) {
  const node = root.querySelector<T>(selector);
  if (!node) throw Error('Missing ' + selector);
  return node;
}
async function select(data: string | Uint8Array) {
  const field = find<HTMLInputElement>('#file');
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  Object.defineProperty(field, 'files', {
    configurable: true,
    value: [{ name: 'arbitrary.json', size: bytes.length, arrayBuffer: async () => bytes.buffer }],
  });
  field.dispatchEvent(new Event('change'));
  await settle();
}
beforeEach(() => {
  reset();
  document.body.replaceChildren(root);
  root.replaceChildren();
  browser.runtime.sendMessage.mockImplementation((raw) => message(raw, sender));
});

describe('local file review', () => {
  it('only exposes preferences and rejects unrelated senders, frames and operations', async () => {
    env.data.language = 'ca';
    env.data.theme = 'dark';
    expect(await importPreferences()).toEqual({ locale: 'ca', theme: 'dark', revision: 0 });
    const transfer = { channel: 'transfer', body: { type: 'preferences' } };
    for (const other of [
      uiSender,
      { ...sender, frameId: 2 },
      { ...sender, id: 'external' },
      { ...sender, url: 'https://example.invalid/import.html' },
    ])
      expect(await message(transfer, other)).toEqual({ ok: false, error: 'restricted' });
    for (const raw of [
      { channel: 'ui', body: { type: 'load' } },
      { channel: 'ui', body: { type: 'recover' } },
      { channel: 'report', body: { type: 'badge', value: 'on' } },
    ])
      expect(await message(raw, sender)).toEqual({ ok: false, error: 'restricted' });
    expect(env.frames).toHaveLength(0);
    expect(browser.action.setBadgeText).not.toHaveBeenCalled();
  });
  it('validates message shape, revision, file byte length and schema again at the writer', async () => {
    const initial = structuredClone(env.data);
    const valid = { type: 'import', revision: 0, text: encodeProfile(newProfile('Demo')) };
    for (const body of [
      { type: 'preferences', extra: 1 },
      { ...valid, revision: 0.1 },
      { ...valid, text: null },
      { ...valid, type: 'save' },
      { ...valid, text: 'bad JSON' },
      { ...valid, extra: 1 },
    ])
      expect(await request(body)).toMatchObject({ ok: false });
    for (const text of ['x'.repeat(LIMITS.fileBytes + 1), 'è'.repeat(LIMITS.fileBytes)])
      await expect(importProfile(0, text)).rejects.toThrow('oversize');
    await expect(
      importProfile(0, JSON.stringify({ format: 'OpenClick', schema: 88, profile: {} })),
    ).rejects.toThrow('version');
    expect(browser.storage.local.set).not.toHaveBeenCalled();
    expect(env.data).toEqual(initial);
  });
  it('keeps rejection visible, clears stale previews, escapes text and allows choosing a different file', async () => {
    const initial = structuredClone(env.data);
    await startImport(root);
    for (const input of [new Uint8Array([255]), new Uint8Array(LIMITS.fileBytes + 1), 'bad JSON']) {
      await select(input);
      expect(find('#error').hidden).toBe(false);
      expect(find('#choose-file').disabled).toBe(false);
      expect(root.querySelector('#confirm-import')).toBeNull();
    }
    await select(encodeProfile(newProfile('<b>Local</b>')));
    expect(find('h2').textContent).toBe('<b>Local</b>');
    expect(root.querySelector('h2 b')).toBeNull();
    expect(find('#error').hidden).toBe(true);
    expect(document.activeElement).toBe(find('h1'));
    find('#other-file').click();
    expect(root.querySelector('#confirm-import')).toBeNull();
    expect(env.data).toEqual(initial);
    find('#close-import').click();
    await settle();
    expect(browser.tabs.remove).toHaveBeenCalledExactlyOnceWith(42);
    expect(browser.storage.local.set).not.toHaveBeenCalled();
  });
  it('imports only once after explicit confirmation and gives every element a fresh binding', async () => {
    const profile = newProfile('Activitat');
    const spec = {
      kind: 'element' as const,
      ref: uid(),
      path: [0, 1],
      tag: 'button',
      u: 0.5,
      v: 0.5,
    };
    profile.targets = [newTarget(spec)];
    profile.mode = 'sequence';
    profile.sequence = { steps: [{ kind: 'wait', ms: 125 }], loops: 3 };
    profile.limit = { kind: 'count', value: 6 };
    env.data.language = 'ca';
    env.data.theme = 'dark';
    await startImport(root);
    await select(encodeProfile(profile));
    expect(document.documentElement.lang).toBe('ca');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(find('dl').textContent).toContain('Seqüència');
    expect(find('dl').textContent).toContain('Cicles3');
    expect(find('dl').textContent).not.toContain('Nombre de clics');
    expect(env.data.profiles).toHaveLength(1);
    const confirm = find('#confirm-import');
    confirm.click();
    confirm.click();
    await settle();
    expect(env.data.profiles).toHaveLength(2);
    expect(env.data.revision).toBe(1);
    expect(browser.storage.local.set).toHaveBeenCalledOnce();
    expect(find('h1').textContent).toBe('Perfil importat');
    const stored = getActive(env.data);
    expect(stored.id).not.toBe(profile.id);
    expect(stored.targets[0]?.spec).not.toEqual(spec);
    expect(stored.sequence).toEqual(profile.sequence);
    expect(env.frames).toHaveLength(0);
  });
  it('rejects stale reviews even when two import tabs approve simultaneously', async () => {
    const text = encodeProfile(newProfile('Local'));
    const outcomes = await Promise.allSettled([importProfile(0, text), importProfile(0, text)]);
    expect(outcomes.map((result) => result.status)).toEqual(['fulfilled', 'rejected']);
    expect(env.data.profiles).toHaveLength(2);
    expect(env.data.revision).toBe(1);
    expect(env.frames).toHaveLength(0);
  });
  it('keeps newer settings and presents a reload action on conflict', async () => {
    env.data.language = 'es';
    await startImport(root);
    const profile = newProfile('Otra');
    profile.limit = { kind: 'duration', value: 1800 };
    await select(encodeProfile(profile));
    expect(find('dl').textContent).toContain('1800 ms');
    env.data.revision++;
    env.data.theme = 'dark';
    find('#confirm-import').click();
    await settle();
    expect(find('#error').textContent).toContain('Recarga');
    expect(find('button.primary').textContent).toContain('Recargar');
    expect(env.data.profiles).toHaveLength(1);
    expect(env.data.theme).toBe('dark');
    expect(browser.storage.local.set).not.toHaveBeenCalled();
  });
  it('shows the selected macro loop policy and delay even when the unrelated clicker has a duration', async () => {
    await startImport(root);
    const profile = newProfile('Playback');
    profile.mode = 'macro';
    profile.limit = { kind: 'duration', value: 125 };
    profile.delayMs = 900;
    profile.macroId = uid();
    profile.macros = [
      {
        id: profile.macroId,
        name: 'Chosen',
        targets: profile.targets,
        steps: [{ kind: 'wait', ms: 200 }],
        loops: 0,
      },
    ];
    await select(encodeProfile(profile));
    expect(find('dl').textContent).toContain('LoopsUntil stopped');
    expect(find('dl').textContent).toContain('Start delay900 ms');
    expect(find('dl').textContent).not.toContain('125 ms');
    expect(find('dl').textContent).not.toContain('Duration');
    expect(env.data.profiles).toHaveLength(1);
  });
  it('shows clicker limits, units and the default action before confirmation', async () => {
    await startImport(root);
    const profile = newProfile('Defaults');
    profile.limit = { kind: 'count', value: 7 };
    profile.unit = 'ms';
    profile.button = 'double';
    await select(encodeProfile(profile));
    expect(find('dl').textContent).toContain('Click count7');
    expect(find('dl').textContent).toContain('Interval100 ms');
    expect(find('dl').textContent).toContain('Click typeDouble click');
    expect(find('dl').textContent).not.toContain('Loops');
  });
  it('prevents capacity and storage failures from becoming apparent successes', async () => {
    const text = encodeProfile(newProfile('Overflow'));
    browser.storage.local.set.mockRejectedValueOnce(Error('quota'));
    await expect(importProfile(0, text)).rejects.toThrow('storage');
    expect(env.data.profiles).toHaveLength(1);
    while (env.data.profiles.length < LIMITS.profiles)
      env.data.profiles.push(newProfile('Existing'));
    await expect(importProfile(0, text)).rejects.toThrow('capacity');
    expect(env.data.revision).toBe(0);
  });
  it('fails closed if the settings reply cannot be validated', async () => {
    browser.runtime.sendMessage.mockResolvedValueOnce({
      ok: true,
      value: { locale: 'unexpected', theme: 'dark', revision: 1 },
    });
    await startImport(root);
    expect(find('#error').hidden).toBe(false);
    expect(root.querySelector('#file')).toBeNull();
    expect(root.querySelector('#confirm-import')).toBeNull();
  });
});
