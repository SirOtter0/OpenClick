import { vi } from 'vitest';
import { newLibrary, uid } from '../src/core/model';
import type { Library } from '../src/core/model';
import { ClickEngine } from '../src/core/engine';
import { FakeClock } from './fake-clock';
import type { Command, Status, Reply } from '../src/platform/protocol';

interface Sender {
  id?: string;
  url?: string;
  tab?: { id: number };
  frameId?: number;
}
type Listener = (message: unknown, sender: Sender, reply: (raw: Reply<unknown>) => void) => boolean;
type Updated = (id: number, changes: { url?: string; status?: string }) => void;
type Shortcut = (command: string, tab?: { id: number }) => void;
type Removed = (id: number) => void;
function hook<T>() {
  let callback: T;
  return {
    addListener: (cb: T) => {
      callback = cb;
    },
    get: () => callback,
  };
}
const id = 'unit-extension';
const address = 'chrome-extension://' + id;
export const uiSender = { id, url: address + '/popup.html' };
const onMessage = hook<Listener>();
const onUpdated = hook<Updated>();
const onRemoved = hook<Removed>();
const onCommand = hook<Shortcut>();
export const env = {
  data: newLibrary(),
  session: {} as Record<string, unknown>,
  active: 8,
  frames: [] as Command[],
  status: blank(),
  installed: true,
  // A busy main thread. The browser queues the message and nobody replies.
  blocked: false,
};
function blank(): Status {
  return {
    backgroundId: null,
    documentId: uid(),
    issue: null,
    tool: 'none',
    recorded: 0,
    stats: new ClickEngine(new FakeClock(), () => 5).snapshot(),
  };
}
export function reset() {
  vi.clearAllMocks();
  Object.assign(env, {
    data: newLibrary(),
    session: {},
    active: 8,
    frames: [],
    status: blank(),
    installed: true,
    blocked: false,
  });
}
export function message(raw: unknown, sender: Sender = uiSender) {
  return new Promise<Reply<unknown>>((resolve) => {
    onMessage.get()(structuredClone(raw), sender, (result) => resolve(structuredClone(result)));
  });
}
const quiet = async () => {};
export const browser = {
  runtime: {
    id,
    getURL: (s: string) => address + s,
    onMessage,
    sendMessage: vi.fn((raw: unknown) => message(raw)),
  },
  storage: {
    session: {
      get: vi.fn(async () => structuredClone(env.session)),
      set: vi.fn(async (data: Record<string, unknown>) => {
        Object.assign(env.session, structuredClone(data));
      }),
      remove: vi.fn(async (key: string) => {
        delete env.session[key];
      }),
    },
    local: {
      get: vi.fn(async () => ({ library: structuredClone(env.data) })),
      set: vi.fn(async ({ library }: { library: Library }) => {
        env.data = structuredClone(library);
      }),
      setAccessLevel: vi.fn(quiet),
    },
  },
  tabs: {
    onUpdated,
    onRemoved,
    query: vi.fn(async (): Promise<{ id: number; status?: string }[]> => [{ id: env.active }]),
    sendMessage: vi.fn(async (id: number, cmd: Command, { frameId }: { frameId: number }) => {
      if (!env.installed || id !== 8 || frameId !== 0) throw Error('no receiver');
      env.frames.push(cmd);
      if (env.blocked) return new Promise<never>(() => {});
      const s = env.status;
      if (cmd.action.op === 'background') {
        s.backgroundId = cmd.action.runId;
        s.stats.state = 'RUNNING';
      }
      if (cmd.action.op === 'start' || cmd.action.op === 'resume') s.stats.state = 'RUNNING';
      if (cmd.action.op === 'pause') s.stats.state = 'PAUSED';
      if (
        cmd.action.op === 'clear' ||
        cmd.action.op === 'stop' ||
        (cmd.action.op === 'stopBackground' && cmd.action.runId === s.backgroundId)
      ) {
        s.stats.state = 'IDLE';
        s.backgroundId = null;
      }
      return { ok: true, value: structuredClone(s) };
    }),
    getCurrent: vi.fn(async (): Promise<{ id: number } | undefined> => ({ id: 42 })),
    remove: vi.fn(quiet),
    create: vi.fn(quiet),
  },
  scripting: {
    executeScript: vi.fn(async () => {
      if (env.blocked) return new Promise<never>(() => {});
      env.installed = true;
      return [{}];
    }),
  },
  action: { setBadgeText: vi.fn(quiet), setBadgeBackgroundColor: vi.fn(quiet) },
  commands: {
    onCommand,
    getAll: vi.fn(async () => [
      { name: 'toggle', shortcut: 'Alt+Shift+K' },
      { name: 'stop', shortcut: 'Alt+Shift+S' },
    ]),
  },
  i18n: { getUILanguage: () => 'en-US' },
};
