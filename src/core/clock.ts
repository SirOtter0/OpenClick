export type Cancel = () => void;
export interface Clock {
  now(): number;
  after(ms: number, run: () => void): Cancel;
}

export const timeoutClock: Clock = {
  now: () => performance.now(),
  after(ms, run) {
    const handle = setTimeout(run, ms);
    return () => clearTimeout(handle);
  },
};

interface TaskQueue {
  postTask(run: () => void, options: { delay: number; signal: AbortSignal }): Promise<void>;
}

// Only one task is outstanding. The browser remains free to throttle or suspend it.
export function pageClock(
  host: { scheduler?: TaskQueue } = globalThis as { scheduler?: TaskQueue },
): Clock {
  const queue = host.scheduler;
  if (!queue?.postTask) return timeoutClock;
  return {
    now: timeoutClock.now,
    after(ms, run) {
      // At and above the 4 ms nesting threshold, ordinary timers are cheap
      // and avoid the coalescing of long task delays seen in Chromium.
      if (ms >= 4) return timeoutClock.after(ms, run);
      const abort = new AbortController();
      let fallback: Cancel | undefined;
      let started = false;
      const task = () => {
        if (abort.signal.aborted || started) return;
        started = true;
        run();
      };
      const retry = () => {
        if (!abort.signal.aborted && !started) fallback = timeoutClock.after(ms, task);
      };
      try {
        void queue.postTask(task, { delay: ms, signal: abort.signal }).catch(retry);
      } catch {
        retry();
      }
      return () => {
        abort.abort();
        fallback?.();
      };
    },
  };
}

export class Scheduler {
  private cancel: Cancel | undefined;
  private generation = 0;
  constructor(readonly clock: Clock) {}

  clear(): void {
    this.generation++;
    this.cancel?.();
    this.cancel = undefined;
  }

  at(deadline: number, run: () => void): void {
    this.clear();
    const epoch = this.generation;
    const wake = () => {
      if (epoch !== this.generation) return;
      this.cancel = undefined;
      const left = deadline - this.clock.now();
      if (left > 0) this.cancel = this.clock.after(Math.max(1, Math.round(left)), wake);
      else run();
    };
    const left = deadline - this.clock.now();
    // Never queue a redundant immediate callback for a future fractional deadline.
    this.cancel = this.clock.after(left > 0 ? Math.max(1, Math.round(left)) : 0, wake);
  }
}

// Correct a small error against the planned timeline. Drop missed slots instead
// of draining a backlog or sending two actions in the same callback.
export function nextBeat(due: number, period: number, fired: number, finished: number): number {
  const planned = due + period;
  if (planned <= finished) return finished + period;
  return Math.max(planned, fired + period / 2);
}
