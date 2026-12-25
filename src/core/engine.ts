import { nextBeat, Scheduler } from './clock';
import type { Clock } from './clock';
import { problem, requireThat } from './model';
import type { ErrorCode, Mode, Profile } from './model';
import { compile, ProgramCursor } from './program';
import type { Click } from './program';
import { Statistics } from './statistics';
import { toCps } from './validate';

export const states = ['IDLE', 'RUNNING', 'PAUSED', 'STOPPING', 'ERROR'] as const;
export type State = (typeof states)[number];
export type Snapshot = ReturnType<ClickEngine['snapshot']>;
export type Dispatch = (action: Click) => number;

export class ClickEngine {
  private readonly timer: Scheduler;
  private readonly stats = new Statistics();
  private state: State = 'IDLE';
  private error: ErrorCode | null = null;
  private mode: Mode = 'click';
  private rate = 0;
  private cursor: ProgramCursor | undefined;
  private deadline = 0;
  private began = 0;
  private frozen = 0;
  private count = 0;
  private waiting = false;
  private epoch = 0;

  constructor(
    private readonly clock: Clock,
    private readonly dispatch: Dispatch,
    private readonly change: (state: State) => void = () => {},
  ) {
    this.timer = new Scheduler(clock);
  }
  get active(): boolean {
    return this.state === 'RUNNING' || this.state === 'PAUSED';
  }
  get awaiting(): boolean {
    return this.waiting;
  }
  private transition(state: State): void {
    this.state = state;
    this.change(state);
  }
  private position(): number {
    return this.state === 'RUNNING' && !this.waiting ? this.clock.now() - this.began : this.frozen;
  }

  start(profile: Profile, waitForCursor = false): void {
    requireThat(!this.active && this.state !== 'STOPPING', 'busy');
    const plan = compile(structuredClone(profile));
    this.epoch++;
    this.error = null;
    this.count = 0;
    this.mode = profile.mode;
    this.rate = toCps(profile.intervalMs);
    this.cursor = new ProgramCursor(plan);
    this.stats.reset(0);
    this.waiting = waitForCursor;
    this.frozen = -profile.delayMs;
    this.began = this.clock.now() - this.frozen;
    this.deadline = this.cursor.current.kind === 'wait' ? this.cursor.current.ms : 0;
    this.transition('RUNNING');
    this.arm();
  }

  cursorReady(): void {
    if (!this.waiting) return;
    this.waiting = false;
    this.began = this.clock.now() - this.frozen;
    this.arm();
  }

  pause(): void {
    if (this.state !== 'RUNNING') return;
    this.frozen = this.position();
    this.timer.clear();
    this.transition('PAUSED');
  }

  resume(waitForCursor = false): void {
    if (this.state !== 'PAUSED') return;
    this.waiting ||= waitForCursor;
    this.began = this.clock.now() - this.frozen;
    this.transition('RUNNING');
    this.arm();
  }

  stop(): void {
    if (this.state === 'IDLE' || this.state === 'STOPPING') return;
    this.finish(null);
  }
  fail(code: ErrorCode): void {
    this.finish(code);
  }

  private finish(code: ErrorCode | null): void {
    this.epoch++;
    this.frozen = this.position();
    this.timer.clear();
    this.waiting = false;
    this.error = code;
    this.transition('STOPPING');
    this.transition(code ? 'ERROR' : 'IDLE');
  }
  reset(): void {
    this.stats.reset(Math.max(0, this.position()));
  }

  private arm(): void {
    if (this.state !== 'RUNNING' || this.waiting) return;
    const limit = this.cursor?.program.limit;
    const wake = limit?.kind === 'duration' ? Math.min(this.deadline, limit.value) : this.deadline;
    this.timer.at(this.began + wake, () => {
      try {
        this.tick();
      } catch (error) {
        this.fail(problem(error));
      }
    });
  }

  private tick(): void {
    if (this.state !== 'RUNNING' || !this.cursor) return;
    const { cursor, epoch } = this;
    const { limit } = cursor.program;
    const fired = this.position();
    if (limit.kind === 'duration' && fired >= limit.value) {
      this.stop();
      return;
    }
    const current = cursor.current;
    if (current.kind === 'click') {
      const sent = this.dispatch(current);
      if (this.epoch !== epoch) return;
      this.stats.sent(fired, Math.max(0, fired - this.deadline), sent);
      this.count++;
      if (limit.kind === 'count' && this.count >= limit.value) {
        this.stop();
        return;
      }
    }
    if (!cursor.advance()) {
      this.stop();
      return;
    }
    const next = cursor.current;
    const finished = this.position();
    // A wait defines the full gap. It replaces the preceding automatic interval.
    if (next.kind === 'wait') this.deadline = fired + next.ms;
    else if (current.kind === 'wait') this.deadline = finished;
    else this.deadline = nextBeat(this.deadline, current.intervalMs, fired, finished);
    this.arm();
  }

  snapshot() {
    const elapsed = this.position();
    const c = this.cursor;
    const current = c?.current;
    const limit = c?.program.limit;
    const duration = limit?.kind === 'duration' ? limit.value : 0;
    return {
      state: this.state,
      error: this.error,
      mode: this.mode,
      awaiting: this.waiting,
      requestedCps: current?.kind === 'click' ? toCps(current.intervalMs) : this.rate,
      ...this.stats.snapshot(Math.max(0, elapsed), !this.active),
      remainingDelayMs: this.active ? Math.max(0, -elapsed) : 0,
      runActions: this.count,
      runElapsedMs: Math.max(0, elapsed),
      actionIndex: c?.index ?? 0,
      actionCount: c?.program.instructions.length ?? 0,
      repetition: c?.repetition ?? 0,
      loops: c?.completed ?? 0,
      progress:
        limit?.kind === 'count'
          ? this.count / limit.value
          : duration
            ? Math.min(1, Math.max(0, elapsed) / duration)
            : c?.program.loops
              ? (c.completed + c.index / c.program.instructions.length) / c.program.loops
              : null,
    };
  }
}
