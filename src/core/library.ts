import { Fault, getActive, LIMITS, newLibrary, newTarget, requireThat, uid } from './model';
import type { Library, Macro, Profile, TargetSpec } from './model';
import { checkLibrary, checkProfile, exact, object } from './validate';

export function byteSize(text: string) {
  return new TextEncoder().encode(text).length;
}

export function encodeProfile(profile: Profile): string {
  checkProfile(profile);
  const text = JSON.stringify({ format: 'OpenClick', schema: 1, profile });
  requireThat(byteSize(text) <= LIMITS.fileBytes, 'oversize');
  return text;
}

export function decodeProfile(text: string): Profile {
  requireThat(typeof text === 'string' && byteSize(text) <= LIMITS.fileBytes, 'oversize');
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Fault('invalid');
  }
  exact(file, 'format schema profile');
  requireThat(file.format === 'OpenClick');
  requireThat(file.schema === 1, 'version');
  checkProfile(file.profile);
  const profile = file.profile;
  profile.id = uid();
  // Imported IDs never grant access to a pre-existing in-memory binding.
  for (const item of [profile, ...profile.macros]) {
    for (const target of item.targets) if (target.spec.kind === 'element') target.spec.ref = uid();
  }
  return profile;
}

export function migrate(raw: unknown): Library {
  object(raw);
  if (raw.schema === 0) {
    // Pre-revision development format, with identical validated profiles.
    exact(raw, 'schema active profiles theme language');
    const upgraded = { ...raw, schema: 1, revision: 0 };
    checkLibrary(upgraded);
    return upgraded;
  }
  requireThat(raw.schema === 1, 'version');
  checkLibrary(raw);
  return raw;
}

export interface Store {
  read(): Promise<unknown>;
  write(data: Library): Promise<void>;
}

export interface Stamp {
  revision: number;
  profileId: string;
  macroId: string | null;
}

export class LibraryStore {
  private tail: Promise<void> = Promise.resolve();
  private lastEdit: { id: string; base: number; revision: number } | undefined;
  private waiting: { change: { data: Library; id: string }; result: Promise<Library> } | undefined;
  constructor(private readonly area: Store) {}
  private serial<T>(work: () => Promise<T>): Promise<T> {
    // A read, another writer or a capture must see its own place in the queue.
    this.waiting = undefined;
    const next = this.tail.then(work);
    this.tail = next.then(
      () => {},
      () => {},
    );
    return next;
  }
  private async write(next: Library): Promise<Library> {
    checkLibrary(next);
    for (const p of next.profiles) encodeProfile(p);
    requireThat(byteSize(JSON.stringify(next)) <= LIMITS.storeBytes, 'oversize');
    try {
      await this.area.write(next);
      this.lastEdit = undefined;
    } catch {
      throw new Fault('storage');
    }
    return next;
  }
  private async load(): Promise<Library> {
    let raw: unknown;
    try {
      raw = await this.area.read();
    } catch {
      throw new Fault('storage');
    }
    if (raw === undefined) return this.write(newLibrary());
    const lib = migrate(raw);
    if (raw !== lib) return this.write(lib);
    return lib;
  }
  read() {
    return this.serial(() => this.load());
  }
  save(data: Library, id = uid(), after: string | null = null) {
    // Consecutive snapshots from the same popup may replace a waiting one.
    // Once a write has started its input is immutable. No library is cached
    // after completion, only the last successful edit's ID and revision pair.
    const queued = this.waiting;
    if (queued && after === queued.change.id && data.revision === queued.change.data.revision) {
      queued.change.data = data;
      queued.change.id = id;
      return queued.result;
    }
    const change = { data, id };
    const result = this.serial(async () => {
      if (this.waiting?.change === change) this.waiting = undefined;
      const current = await this.load();
      const base = change.data.revision;
      if (after === null) requireThat(current.revision === base, 'conflict');
      else
        requireThat(
          this.lastEdit?.id === after &&
            this.lastEdit.base === base &&
            this.lastEdit.revision === current.revision,
          'conflict',
        );
      const saved = await this.write({ ...change.data, revision: current.revision + 1 });
      this.lastEdit = { id: change.id, base, revision: saved.revision };
      return saved;
    });
    this.waiting = { change, result };
    return result;
  }
  importProfile(revision: number, text: string) {
    return this.serial(async () => {
      const current = await this.load();
      requireThat(current.revision === revision, 'conflict');
      requireThat(current.profiles.length < LIMITS.profiles, 'capacity');
      // Revalidate the exact reviewed document here and issue fresh IDs.
      const profile = decodeProfile(text);
      await this.write({
        ...current,
        profiles: [...current.profiles, profile],
        active: profile.id,
        revision: current.revision + 1,
      });
    });
  }
  recover() {
    return this.serial(async () => {
      // A stale recovery screen must not replace a valid concurrent repair.
      let current: Library | undefined;
      try {
        current = await this.load();
      } catch (error) {
        if (!(error instanceof Fault) || error.code === 'storage') throw error;
      }
      requireThat(!current, 'conflict');
      return this.write(newLibrary());
    });
  }
  capture(stamp: Stamp, result: { spec: TargetSpec; replace: string | null } | { macro: Macro }) {
    return this.serial(async () => {
      const data = await this.load();
      const p = getActive(data);
      requireThat(stamp.revision === data.revision && stamp.profileId === p.id, 'conflict');
      if ('macro' in result) {
        requireThat(stamp.macroId === null && p.macros.length < LIMITS.macros, 'capacity');
        p.macros.push(result.macro);
        p.macroId = result.macro.id;
        p.mode = 'macro';
      } else {
        const track = stamp.macroId === null ? p : p.macros.find((m) => m.id === stamp.macroId);
        requireThat(track, 'conflict');
        if (result.replace !== null) {
          const selected = track.targets.find((t) => t.id === result.replace);
          requireThat(selected, 'conflict');
          selected.spec = result.spec;
        } else track.targets.push(newTarget(result.spec));
      }
      data.revision++;
      return this.write(data);
    });
  }
}
