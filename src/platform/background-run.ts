import { browser } from 'wxt/browser';
import { problem, requireThat, uid } from '../core/model';
import { checkId, exact, range } from '../core/validate';
import type { Action, Status, View } from './protocol';

type Send = (tabId: number, documentId: string, action: Action) => Promise<Status>;
interface Owner {
  tabId: number;
  documentId: string;
  runId: string;
}

// The session area survives worker suspension but contains no program or URL.
// A stored entry can locate an already running document. It cannot start one.
async function owner(): Promise<Owner | null> {
  const { backgroundRun: run } = await browser.storage.session.get('backgroundRun');
  if (run === undefined) return null;
  exact(run, 'tabId documentId runId');
  range(run.tabId, 0, Number.MAX_SAFE_INTEGER, true);
  checkId(run.documentId);
  checkId(run.runId);
  return { tabId: run.tabId, documentId: run.documentId, runId: run.runId };
}

// The document that owned the run no longer exists.
const gone = (error: unknown) => ['disconnected', 'navigation'].includes(problem(error));

async function clear() {
  await browser.storage.session.remove('backgroundRun');
  await browser.action.setBadgeText({ text: '' });
}

export class BackgroundRun {
  private tail = Promise.resolve();
  private cancellation = 0;
  // Until a worker has looked up the session it cannot assume there is no owner.
  private knownTab: number | null | undefined;
  constructor(private readonly send: Send) {}

  // Serialize starts, completion reports and cleanup, including a count of one.
  // Never wait for a popup or for a user decision while holding this queue.
  private serial<T>(work: () => Promise<T>) {
    const next = this.tail.then(work);
    this.tail = next.then(
      () => {},
      () => {},
    );
    return next;
  }

  get generation() {
    return this.cancellation;
  }

  private async read() {
    const run = await owner();
    this.knownTab = run?.tabId ?? null;
    return run;
  }

  private async release() {
    await clear();
    this.knownTab = null;
  }

  private async live(): Promise<{ run: Owner; status: Status | null } | null> {
    const run = await this.read();
    if (!run) return null;
    try {
      const status = await this.send(run.tabId, run.documentId, { op: 'status' });
      if (status.backgroundId === run.runId) return { run, status };
    } catch (error) {
      // Silence does not end a run. Keep it listed so it can still be stopped.
      if (problem(error) === 'unresponsive') return { run, status: null };
      if (!gone(error)) throw error;
    }
    await this.release();
    return null;
  }

  view(activeTab: number): Promise<View | null> {
    return this.serial(async () => {
      const current = await this.live();
      if (!current) return null;
      const tabId = current.run.tabId;
      return {
        tabId,
        status: current.status,
        issue: current.status ? null : 'unresponsive',
        ...(tabId === activeTab ? {} : { remote: true as const }),
      };
    });
  }

  start(
    tabId: number,
    documentId: string,
    generation: number,
    begin: (runId: string, check: () => void) => Promise<Status>,
  ) {
    return this.serial(async () => {
      const check = () => requireThat(this.cancellation === generation, 'cancelled');
      check();
      requireThat(!(await this.live()), 'busy');
      const runId = uid();
      const run: Owner = { tabId, documentId, runId };
      await browser.storage.session.set({ backgroundRun: run });
      this.knownTab = tabId;
      try {
        await browser.action.setBadgeText({ text: 'BG' });
        const status = await begin(runId, check);
        requireThat(status.backgroundId === runId, 'disconnected');
        return status;
      } catch (error) {
        // Even a lost acknowledgement must not leave unattended playback.
        await this.send(tabId, documentId, { op: 'stopBackground', runId }).catch(() => {});
        await this.release();
        throw error;
      }
    });
  }

  ended(tabId: number, runId: string) {
    return this.serial(async () => {
      const run = await this.read();
      if (run?.tabId === tabId && run.runId === runId) await this.release();
    });
  }

  // A new document must not inherit another document's controls. Browser
  // events can wake a fresh worker after the previous content script is gone.
  async tabLost(tabId: number, removed: boolean) {
    if (this.knownTab !== undefined && this.knownTab !== tabId) return;
    await this.serial(async () => {
      const run = await this.read();
      if (run?.tabId !== tabId) return;
      // The cancellation stays queued in a stuck page that is on its way out.
      if (!removed)
        await this.cancel(run).catch((error: unknown) => {
          if (problem(error) !== 'unresponsive') throw error;
        });
      await this.release();
    });
  }

  // Some events only hint at a new document. Ask the one that owns the run.
  async verify(tabId: number) {
    if (this.knownTab !== undefined && this.knownTab !== tabId) return;
    await this.serial(async () => {
      if ((await this.read())?.tabId === tabId) await this.live();
    });
  }

  private async cancel(run: Owner) {
    try {
      await this.send(run.tabId, run.documentId, { op: 'stopBackground', runId: run.runId });
    } catch (error) {
      if (!gone(error)) throw error;
    }
  }

  async stop() {
    this.cancellation++;
    // Send immediately even if a status query or a start is awaiting its reply.
    // The generation check cancels starts that have not yet sent a command.
    const run = await owner();
    if (!run) return;
    await this.cancel(run);
    await this.ended(run.tabId, run.runId);
  }
}
