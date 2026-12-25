import { browser } from 'wxt/browser';
import type { Browser } from 'wxt/browser';
import {
  Fault,
  fixedPoint,
  getActive,
  getMacro,
  LIMITS,
  problem,
  requireThat,
  uid,
} from '../core/model';
import type { Profile } from '../core/model';
import { exact } from '../core/validate';
import { LibraryStore } from '../core/library';
import { BackgroundRun } from './background-run';
import { detect } from '../i18n/page';
import {
  checkReport,
  checkStatus,
  checkTransfer,
  checkUi,
  respond,
  unwrap,
  WAIT,
} from './protocol';
import type { Action, Command, Intent, Report, Status, Transfer, Ui, View } from './protocol';

const store = new LibraryStore({
  read: async () => (await browser.storage.local.get('library')).library,
  write: async (library) => browser.storage.local.set({ library }),
});
const installing = new Map<number, Promise<Status>>();
const epochs = new Map<number, number>();
const background = new BackgroundRun(send);

async function foreground() {
  const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
  requireThat(tab?.id !== undefined && tab.id >= 0, 'inactive');
  return { id: tab.id, loading: tab.status === 'loading' };
}
async function active(): Promise<number> {
  return (await foreground()).id;
}

// One stuck page must never hold the popup, a shortcut or the queue of the
// Across tabs run, which other tabs need for their own stop.
async function bounded<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const silence = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Fault('unresponsive')), WAIT.reply);
  });
  try {
    return await Promise.race([work, silence]);
  } finally {
    clearTimeout(timer);
  }
}

async function send(tabId: number, documentId: string | null, action: Action): Promise<Status> {
  const cmd: Command = {
    channel: 'page',
    documentId,
    action,
    id: uid(),
    expires: Date.now() + WAIT.begin,
  };
  let raw: unknown;
  try {
    raw = await bounded(browser.tabs.sendMessage(tabId, cmd, { frameId: 0 }));
  } catch (error) {
    if (problem(error) === 'unresponsive') throw error;
    throw new Fault('disconnected');
  }
  requireThat(raw, 'disconnected');
  const status = unwrap(raw);
  checkStatus(status);
  requireThat(documentId === null || documentId === status.documentId, 'navigation');
  return status;
}

async function install(tabId: number): Promise<Status> {
  try {
    return await send(tabId, null, { op: 'status' });
  } catch (error) {
    if (problem(error) !== 'disconnected') throw error;
  }
  try {
    requireThat((await active()) === tabId, 'inactive');
    const injection = await bounded(
      browser.scripting.executeScript({
        target: { tabId, frameIds: [0] },
        // Firefox would otherwise wait for a slow document to finish loading.
        injectImmediately: true,
        files: ['/engine.js'],
      }),
    );
    requireThat(injection.length, 'restricted');
  } catch (error) {
    if (problem(error) === 'unresponsive') throw error;
    // Chromium grants no access until the main document has fully arrived.
    throw new Fault((await foreground()).loading ? 'loading' : 'restricted');
  }
  try {
    return await send(tabId, null, { op: 'status' });
  } catch (error) {
    // Firefox can resolve executeScript for a browser-owned document
    // without installing a receiver. Distinguish initial lack of access
    // from a later loss of an established tab connection.
    if (problem(error) === 'disconnected') throw new Fault('restricted');
    throw error;
  }
}

function ensure(tabId: number) {
  const prior = installing.get(tabId);
  if (prior) return prior;
  const job = install(tabId).finally(() => {
    installing.delete(tabId);
  });
  installing.set(tabId, job);
  return job;
}

async function open(): Promise<View> {
  const tabId = await active();
  try {
    // A cross-tab stop needs no injection into the newly selected page.
    const remote = await background.view(tabId);
    if (remote) return remote;
    return { tabId, status: await ensure(tabId), issue: null };
  } catch (error) {
    return { tabId, status: null, issue: problem(error) };
  }
}

// Only send the chosen program to the content script. Other profiles and
// unrelated recordings stay in trusted extension contexts.
function forPage(p: Profile): Profile {
  const macro = p.mode === 'macro' ? getMacro(p) : undefined;
  return {
    ...p,
    name: 'Run',
    targets: macro ? [] : p.targets,
    sequence: p.mode === 'sequence' ? p.sequence : { steps: [], loops: 1 },
    macroId: macro?.id ?? null,
    macros: macro ? [{ ...macro, name: 'Run' }] : [],
  };
}

function epoch(tabId: number) {
  const prior = epochs.get(tabId);
  if (prior !== undefined) return prior;
  epochs.set(tabId, 0);
  return 0;
}
function invalidate(tabId: number) {
  epochs.set(tabId, epoch(tabId) + 1);
}

async function route(
  tabId: number,
  documentId: string,
  intent: Intent,
  initial = epoch(tabId),
  expectedRevision?: number,
) {
  if (intent.op === 'stopBackground') {
    const status = await send(tabId, documentId, intent);
    await background.ended(tabId, intent.runId);
    return status;
  }
  if (intent.op === 'stop') {
    invalidate(tabId);
    return send(tabId, documentId, { op: 'stop' });
  }
  if (
    intent.op === 'status' ||
    intent.op === 'reset' ||
    intent.op === 'pause' ||
    intent.op === 'clear' ||
    intent.op === 'finish'
  )
    return send(tabId, documentId, { op: intent.op });
  if (intent.op === 'resume') {
    requireThat(tabId === (await active()), 'inactive');
    requireThat(epoch(tabId) === initial, 'cancelled');
    return send(tabId, documentId, { op: 'resume' });
  }
  const generation = background.generation;
  const data = await store.read();
  // Never run a different profile if a second window changed the library.
  requireThat(expectedRevision === undefined || data.revision === expectedRevision, 'conflict');
  const p = getActive(data);
  const locale = detect(data.language, browser.i18n.getUILanguage());
  const stamp = { revision: data.revision, profileId: p.id, macroId: null };
  let action: Action;
  if (intent.op === 'background') {
    requireThat(fixedPoint(p));
    requireThat(tabId === (await active()), 'inactive');
    requireThat(epoch(tabId) === initial, 'cancelled');
    return background.start(tabId, documentId, generation, async (runId, check) => {
      requireThat(tabId === (await active()), 'inactive');
      requireThat(epoch(tabId) === initial, 'cancelled');
      check();
      return send(tabId, documentId, { op: 'background', profile: forPage(p), locale, runId });
    });
  } else if (intent.op === 'pick') {
    const track = intent.macroId === null ? p : p.macros.find((m) => m.id === intent.macroId);
    requireThat(
      track && (intent.replace === null || track.targets.some((t) => t.id === intent.replace)),
      'conflict',
    );
    requireThat(intent.replace !== null || track.targets.length < LIMITS.targets, 'capacity');
    action = {
      op: 'pick',
      stamp: { ...stamp, macroId: intent.macroId },
      locale,
      kind: intent.kind,
      markers: p.markers,
      replace: intent.replace,
    };
  } else if (intent.op === 'record') {
    requireThat(p.macros.length < LIMITS.macros, 'capacity');
    action = { op: 'record', locale, stamp };
  } else if (intent.op === 'start') action = { op: 'start', profile: forPage(p), locale };
  else throw new Fault('invalid');
  requireThat(tabId === (await active()), 'inactive');
  requireThat(epoch(tabId) === initial, 'cancelled');
  return send(tabId, documentId, action);
}

// Emergency route of the stop shortcut and of a popup that got no reply. It
// names no document, so it also reaches a page that changed or is stuck.
async function halt(tabId: number) {
  invalidate(tabId);
  await Promise.all([
    send(tabId, null, { op: 'stop' }).catch((error: unknown) => {
      if (problem(error) === 'unresponsive') throw error;
      return badge(tabId, 'off');
    }),
    background.stop(),
  ]);
  return null;
}

async function ui(msg: Ui) {
  switch (msg.type) {
    case 'open':
      return open();
    case 'halt':
      return halt(await active());
    case 'load':
      return store.read();
    case 'save':
      return (await store.save(msg.data, msg.id, msg.after)).revision;
    case 'recover':
      return store.recover();
    case 'control':
      return route(msg.tabId, msg.documentId, msg.intent, epoch(msg.tabId), msg.revision);
  }
}

async function badge(tabId: number, value: Extract<Report, { type: 'badge' }>['value']) {
  // null clears a tab override so the browser can display the shared BG badge.
  const text = { on: 'ON', pause: 'II', off: null, rec: 'REC', pick: '+', error: '!' }[value];
  const color = value === 'error' || value === 'rec' ? '#bc1e3c' : '#1746c9';
  // Both browsers accept null to remove an override. The Chromium declarations
  // expose only the optional string form.
  const action = browser.action as typeof browser.action & {
    setBadgeText(details: { tabId: number; text: string | null }): Promise<void>;
  };
  await Promise.all([
    browser.action.setBadgeBackgroundColor({ tabId, color }),
    action.setBadgeText({ tabId, text }),
  ]);
}
async function fromPage(tabId: number, msg: Report) {
  if (msg.type === 'badge') await badge(tabId, msg.value);
  else if (msg.type === 'ended') await background.ended(tabId, msg.runId);
  else if (msg.type === 'picked')
    await store.capture(msg.stamp, { spec: msg.spec, replace: msg.replace });
  else await store.capture(msg.stamp, { macro: msg.macro });
  return null;
}

// The file review tab cannot inspect existing profiles, control a page or reset storage.
async function transfer(msg: Transfer) {
  if (msg.type === 'preferences') {
    const { language, theme, revision } = await store.read();
    return { locale: detect(language, browser.i18n.getUILanguage()), theme, revision };
  }
  await store.importProfile(msg.revision, msg.text);
  return null;
}

async function receive(raw: unknown, sender: Browser.runtime.MessageSender) {
  requireThat(sender.id === browser.runtime.id, 'restricted');
  exact(raw, 'channel body');
  const importer = sender.url === browser.runtime.getURL('/import.html');
  if (importer || raw.channel === 'transfer') {
    requireThat(
      importer &&
        raw.channel === 'transfer' &&
        (sender.frameId === undefined || sender.frameId === 0),
      'restricted',
    );
    checkTransfer(raw.body);
    return transfer(raw.body);
  }
  if (raw.channel === 'ui') {
    requireThat(sender.url === browser.runtime.getURL('/popup.html'), 'restricted');
    checkUi(raw.body);
    return ui(raw.body);
  }
  requireThat(
    raw.channel === 'report' && sender.tab?.id !== undefined && sender.frameId === 0,
    'restricted',
  );
  checkReport(raw.body);
  return fromPage(sender.tab.id, raw.body);
}

async function shortcut(command: string, id?: number) {
  const tabId = id ?? (await active());
  if (command === 'stop') {
    await halt(tabId);
    return;
  }
  if (command !== 'toggle' && command !== 'pick') return;
  const initial = epoch(tabId);
  try {
    const view = await background.view(tabId);
    // A toggle in another tab must not silently duplicate the fixed point.
    if (view?.remote || initial !== epoch(tabId)) return;
    const status = view?.status ?? (await ensure(tabId));
    if (status.tool !== 'none') return;
    if (command === 'pick') {
      const data = await store.read();
      const p = getActive(data);
      const primary = p.targets[0];
      await route(
        tabId,
        status.documentId,
        { op: 'pick', kind: p.pick, replace: primary?.id ?? null, macroId: null },
        initial,
        data.revision,
      );
    } else {
      const op =
        status.stats.state === 'RUNNING'
          ? 'pause'
          : status.stats.state === 'PAUSED'
            ? 'resume'
            : 'start';
      await route(tabId, status.documentId, { op }, initial);
    }
  } catch (error) {
    if (problem(error) !== 'cancelled') await badge(tabId, 'error');
  }
}

function left(tabId: number) {
  void background.tabLost(tabId, false).catch(() => {});
  if (!epochs.has(tabId) && !installing.has(tabId)) return;
  invalidate(tabId);
  void send(tabId, null, { op: 'clear' }).catch(() => {});
  void badge(tabId, 'off').catch(() => {});
}

// Chromium says "loading" for every history entry of a tab, including that of
// a frame and one that keeps the address, which it may repeat. A page that
// answers is still there, and it ends its own session if its address differs.
async function loading(tabId: number) {
  void background.verify(tabId).catch(() => {});
  if (!epochs.has(tabId) && !installing.has(tabId)) return;
  try {
    await send(tabId, null, { op: 'status' });
  } catch (error) {
    if (problem(error) === 'unresponsive') return;
    invalidate(tabId);
    await badge(tabId, 'off');
  }
}

export function coordinate() {
  browser.runtime.onMessage.addListener((raw: unknown, sender, reply) => {
    void respond(() => receive(raw, sender)).then(reply);
    return true;
  });
  browser.commands.onCommand.addListener((command, tab) => {
    void shortcut(command, tab?.id).catch(() => {});
  });
  browser.tabs.onUpdated.addListener((id, changes) => {
    if (changes.status !== 'loading' && changes.url === undefined && !changes.discarded) return;
    // Firefox means the page itself, and says so early enough to stop there.
    if (import.meta.env.FIREFOX && changes.status === 'loading') left(id);
    else void loading(id).catch(() => {});
  });
  browser.tabs.onRemoved.addListener((id) => {
    epochs.delete(id);
    installing.delete(id);
    void background.tabLost(id, true).catch(() => {});
  });
  if (typeof browser.storage.local.setAccessLevel === 'function') {
    void browser.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});
  }
}
