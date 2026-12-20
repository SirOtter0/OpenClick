import { describe, it, expect } from 'vitest';
import { getActive, LIMITS, newLibrary, newProfile, newTarget, uid } from '../src/core/model';
import type { Library } from '../src/core/model';
import { LibraryStore, decodeProfile, encodeProfile, migrate } from '../src/core/library';
import { translate, words } from '../src/i18n/strings';
import { detect, pageText } from '../src/i18n/page';

function memory(initial?: unknown) {
  let raw = initial;
  let writes = 0;
  const store = new LibraryStore({
    read: async () => structuredClone(raw),
    write: async (data) => {
      writes++;
      raw = structuredClone(data);
    },
  });
  return { store, writes: () => writes };
}

describe('local profile transactions', () => {
  it('coalesces only adjacent pending snapshots, preserving intervening reads', async () => {
    const base = newLibrary();
    const { store, writes } = memory(base);
    const firstId = uid(),
      secondId = uid(),
      thirdId = uid();
    const one = store.save({ ...base, theme: 'dark' }, firstId);
    const two = store.save({ ...base, theme: 'light' }, secondId, firstId);
    const snapshot = store.read();
    const three = store.save({ ...base, language: 'ca' }, thirdId, secondId);
    expect(await one).toMatchObject({ revision: 1, theme: 'light' });
    expect(await two).toEqual(await snapshot);
    expect(await three).toMatchObject({ revision: 2, language: 'ca' });
    expect(writes()).toBe(2);
  });
  it('rejects unknown, reused and wrong-base predecessors, including a different writer between edits', async () => {
    const base = newLibrary();
    const { store, writes } = memory(base);
    const firstId = uid();
    const first = await store.save({ ...base, theme: 'dark' }, firstId);
    await expect(store.save(first, uid(), firstId)).rejects.toThrow('conflict');
    await expect(store.save(base, uid(), uid())).rejects.toThrow('conflict');
    const nextId = uid();
    const next = await store.save({ ...base, theme: 'light' }, nextId, firstId);
    await expect(store.save(base, uid(), firstId)).rejects.toThrow('conflict');
    const other = await store.save({ ...next, language: 'es' });
    await expect(store.save({ ...base, language: 'ca' }, uid(), nextId)).rejects.toThrow(
      'conflict',
    );
    expect(await store.read()).toEqual(other);
    expect(writes()).toBe(3);
  });
  it('invalidates pending continuations after an import or coordinator restart', async () => {
    const base = newLibrary();
    const { store } = memory(base);
    const firstId = uid();
    const first = await store.save({ ...base, theme: 'light' }, firstId);
    const restarted = memory(first);
    await expect(restarted.store.save(base, uid(), firstId)).rejects.toThrow('conflict');
    await store.importProfile(first.revision, encodeProfile(newProfile('Import')));
    await expect(store.save(base, uid(), firstId)).rejects.toThrow('conflict');
    expect(getActive(await store.read()).name).toBe('Import');
  });
  it('serializes competing creations then rejects stale revisions without data loss', async () => {
    const { store, writes } = memory();
    const [first, other] = await Promise.all([store.read(), store.read()]);
    expect(first).toEqual(other);
    expect(writes()).toBe(1);
    first.profiles.push(newProfile('Test'));
    other.theme = 'dark';
    const [a, b] = await Promise.allSettled([store.save(first), store.save(other)]);
    expect(a.status).toBe('fulfilled');
    expect(b.status).toBe('rejected');
    expect(await store.read()).toMatchObject({ revision: 1, theme: 'auto' });
    expect((await store.read()).profiles).toHaveLength(2);
    expect(writes()).toBe(2);
  });
  it('migrates the development storage format once', async () => {
    const data = newLibrary();
    const old: Partial<Library> = { ...data };
    delete old.revision;
    const { store, writes } = memory({ ...old, schema: 0 });
    expect(await store.read()).toEqual(data);
    expect(await store.read()).toEqual(data);
    expect(writes()).toBe(1);
    expect(() => migrate({ ...data, schema: 3 })).toThrow('version');
    expect(() => migrate({ schema: 0 })).toThrow('invalid');
  });
  it('rejects broken storage until explicit recovery and never resets healthy storage', async () => {
    const { store, writes } = memory({ schema: 1, profiles: [] });
    await expect(store.read()).rejects.toThrow();
    expect(writes()).toBe(0);
    expect((await store.recover()).schema).toBe(1);
    await expect(store.recover()).rejects.toThrow('conflict');
    expect(writes()).toBe(1);
  });
  it('reports read and write failures without claiming a successful save', async () => {
    const bad = async () => {
      throw new Error('device error');
    };
    const store = new LibraryStore({ read: bad, write: bad });
    await expect(store.recover()).rejects.toThrow('storage');
    const writeFails = new LibraryStore({ read: async () => undefined, write: bad });
    await expect(writeFails.read()).rejects.toThrow('storage');
  });
  it('commits captures only to the same active revision and referenced target', async () => {
    const { store } = memory();
    const lib = await store.read();
    const t = getActive(lib).targets[0];
    if (!t) throw new Error();
    const stamp = { profileId: lib.active, revision: 0, macroId: null };
    const point = { kind: 'point' as const, x: 50, y: 42 };
    const one = await store.capture(stamp, { spec: point, replace: t.id });
    expect(getActive(one).targets[0]?.spec).toEqual(point);
    await expect(store.capture(stamp, { spec: point, replace: null })).rejects.toThrow('conflict');
    await expect(
      store.capture({ ...stamp, revision: 1 }, { spec: point, replace: uid() }),
    ).rejects.toThrow('conflict');
    const two = await store.capture({ ...stamp, revision: 1 }, { spec: point, replace: null });
    expect(getActive(two).targets).toHaveLength(2);
    const macro = { id: uid(), name: 'Recorded', steps: [], loops: 1, targets: [] };
    const three = await store.capture({ ...stamp, revision: 2 }, { macro });
    expect(getActive(three)).toMatchObject({ mode: 'macro', macroId: macro.id });
    const four = await store.capture(
      { ...stamp, revision: 3, macroId: macro.id },
      { spec: point, replace: null },
    );
    expect(getActive(four).macros[0]?.targets).toHaveLength(1);
  });
});

describe('strict profile transfer', () => {
  it('round-trips edits and isolates imported bindings', () => {
    const p = newProfile('Perfil · cançó');
    p.intervalMs = 2.5;
    p.targets = [
      newTarget({ kind: 'element', ref: uid(), tag: 'button', path: [1, 3], u: 0.2, v: 0.5 }),
    ];
    const text = encodeProfile(p);
    const other = decodeProfile(text);
    expect(other.id).not.toBe(p.id);
    expect(other.targets[0]?.spec).not.toEqual(p.targets[0]?.spec);
    expect(other.intervalMs).toBe(2.5);
    expect(other.name).toBe('Perfil · cançó');
  });
  it('rejects corrupt, unknown, oversized, executable and prototype data', () => {
    const profile = newProfile('Valid');
    const file = { format: 'OpenClick', schema: 1, profile };
    const malicious = [
      '{',
      'null',
      '[1]',
      '{"__proto__":{"bad":true}}',
      'x'.repeat(LIMITS.fileBytes + 1),
      ...[
        { ...file, schema: 8 },
        { ...file, format: 'Other' },
        { ...file, profile: { ...profile, intervalMs: 0 } },
        { ...file, profile: { ...profile, script: 'alert(1)' } },
        {
          ...file,
          profile: { ...profile, targets: [], sequence: { steps: [{ kind: 'code' }], loops: 1 } },
        },
      ].map((s) => JSON.stringify(s)),
    ];
    for (const s of malicious) expect(() => decodeProfile(s)).toThrow();
    expect(Object.hasOwn(Object.prototype, 'bad')).toBe(false);
  });
  it('keeps restored macros within the import/export byte budget', () => {
    const p = newProfile('Full');
    const target = newTarget({ kind: 'cursor' });
    p.macros = Array.from({ length: 3 }, () => ({
      id: uid(),
      name: 'Test',
      loops: 1,
      targets: [target],
      steps: Array.from({ length: LIMITS.steps }, () => ({
        kind: 'click' as const,
        targetId: target.id,
        repeat: 1,
        button: null,
        intervalMs: null,
      })),
    }));
    p.macroId = p.macros[0]?.id ?? null;
    expect(() => encodeProfile(p)).toThrow('oversize');
  });
});

describe('locales', () => {
  it('resolves language tags including regional settings and manual overrides', () => {
    expect(detect('auto', 'es-ES')).toBe('es');
    expect(detect('auto', 'CA_es')).toBe('ca');
    expect(detect('auto', 'de')).toBe('en');
    expect(detect('es', 'en')).toBe('es');
  });
  it('has nonempty translations for popup and page controls', () => {
    for (const locale of ['en', 'es', 'ca'] as const) {
      for (const k of Object.keys(words) as (keyof typeof words)[])
        expect(translate(locale, k).trim()).toBeTruthy();
      expect(Object.keys(pageText[locale]).sort()).toEqual(Object.keys(pageText.en).sort());
      expect(Object.values(pageText[locale]).every((v) => v.trim())).toBe(true);
    }
  });
});
