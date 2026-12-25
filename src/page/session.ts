import { ClickEngine } from '../core/engine';
import type { State } from '../core/engine';
import { pageClock, Scheduler } from '../core/clock';
import type { Clock } from '../core/clock';
import { compile } from '../core/program';
import { Fault, fixedPoint, problem, requireThat, uid } from '../core/model';
import type { ErrorCode, Locale, Target, TargetSpec } from '../core/model';
import { pageText } from '../i18n/page';
import type { Action, Command, Report, Status, Tool } from '../platform/protocol';
import { Overlay } from './overlay';
import { outermost, pointAt, Resolver } from './targets';
import type { Position } from './targets';
import { dispatchClick } from './dispatch';
import { Recorder } from './recorder';

type Pick = Extract<Action, { op: 'pick' }>;
type RecordAction = Extract<Action, { op: 'record' }>;
type Badge = Extract<Report, { type: 'badge' }>['value'];
interface Bridge {
  notify: (report: Report) => Promise<void>;
  valid: () => boolean;
}

function programTargets(profile: Extract<Action, { op: 'start' }>['profile']): Target[] {
  const targets = new Map<string, Target>();
  for (const item of compile(profile).instructions)
    if (item.kind === 'click') targets.set(item.target.id, item.target);
  return [...targets.values()];
}

// An empty fragment is still the same place. Links to "#" often act as buttons.
const address = () => location.href.replace(/#$/, '');

export class PageSession {
  private readonly overlay = new Overlay(() => this.lostIndicator());
  private readonly resolver = new Resolver(this.overlay.owns, this.overlay.flip);
  private readonly engine: ClickEngine;
  private readonly arrival: Scheduler;
  private readonly seen = new Set<string>();
  private readonly listeners = new AbortController();
  private documentId = uid();
  private href = address();
  private tool: Tool = 'none';
  private locale: Locale = 'en';
  private pick: Pick | undefined;
  private recording: { recorder: Recorder; action: RecordAction } | undefined;
  private taken: { x: number; y: number; at: number } | undefined;
  private issue: ErrorCode | null = null;
  private lastMark = 0;
  private marks = false;
  private follows = false;
  private spot: Position | undefined;
  private background: { id: string; node: WeakRef<Element> } | undefined;
  private watch: ReturnType<typeof setInterval> | undefined;
  private epoch = 0;
  private disposed = false;

  constructor(
    private readonly bridge: Bridge,
    private readonly clock: Clock = pageClock(),
  ) {
    this.arrival = new Scheduler(clock);
    this.engine = new ClickEngine(
      clock,
      (action) => {
        this.guard(Boolean(this.background));
        const hit = this.resolver.resolve(action.target.spec);
        if (this.background) requireThat(this.background.node.deref() === hit.node, 'blocked');
        const sent = dispatchClick(
          hit,
          action.button,
          () =>
            this.engine.active &&
            address() === this.href &&
            (!document.hidden || !!this.background),
        );
        // The page can end the session from its own listener.
        if (
          this.marks &&
          this.engine.active &&
          !document.hidden &&
          this.clock.now() - this.lastMark >= 100
        ) {
          this.lastMark = this.clock.now();
          this.overlay.mark([hit]);
        }
        this.moved();
        return sent;
      },
      (state) => this.changed(state),
    );
  }
  bind() {
    const options = { capture: true, signal: this.listeners.signal };
    window.addEventListener(
      'keydown',
      (e) => {
        if (
          e.isTrusted &&
          e.key === 'Escape' &&
          this.live() &&
          (this.tool !== 'none' ||
            this.engine.active ||
            this.issue ||
            this.engine.snapshot().error ||
            this.overlay.connected)
        ) {
          this.halt();
          e.preventDefault();
          e.stopImmediatePropagation();
        }
      },
      options,
    );
    window.addEventListener('pointermove', this.move, { ...options, passive: true });
    window.addEventListener('pointerout', this.out, { ...options, passive: true });
    for (const name of [
      'pointerdown',
      'mousedown',
      'mouseup',
      'pointerup',
      'click',
      'auxclick',
      'dblclick',
      'contextmenu',
    ]) {
      window.addEventListener(name, this.mouse, options);
    }
    document.addEventListener(
      'visibilitychange',
      () => {
        if (!document.hidden) {
          this.overlay.renew();
          return;
        }
        if (this.tool !== 'none') this.halt();
        else if (!this.background) this.engine.pause();
      },
      options,
    );
    document.addEventListener(
      'fullscreenchange',
      (e) => {
        if (!e.isTrusted) return;
        this.overlay.raise();
        // The browser keeps the Escape that leaves full screen for itself.
        // Honor it as the stop that it means everywhere else.
        const running = this.engine.snapshot().state === 'RUNNING';
        if (running && !this.background && !document.fullscreenElement) this.halt();
      },
      options,
    );
    // Firefox tells the background, and in time.
    const { navigation } = window as { navigation?: Navigation };
    if (!import.meta.env.FIREFOX) navigation?.addEventListener('navigate', this.leaving, options);
    window.addEventListener('pagehide', this.navigated, options);
    window.addEventListener('popstate', this.moved, options);
    window.addEventListener('hashchange', this.moved, options);
  }

  // A Chromium content world can keep DOM listeners after an extension
  // reload. Retire the entire old instance before it can consume input
  // intended for the new session, especially a trusted emergency Escape.
  private live(): boolean {
    if (!this.disposed && !this.bridge.valid()) this.dispose();
    return !this.disposed;
  }
  private guard(allowHidden = false) {
    requireThat(!this.disposed && this.bridge.valid(), 'disconnected');
    requireThat(!document.hidden || allowHidden, 'inactive');
    requireThat(address() === this.href, 'navigation');
    // A page that blocks its own thread also holds up the renewal. Catch up.
    if (this.overlay.expired) this.overlay.renew();
    // Hidden documents may throttle the animation and its renewal differently.
    // The host and its mutation observer still guard every dispatch.
    requireThat(this.overlay.connected && (document.hidden || !this.overlay.expired), 'indicator');
  }
  private navigated = () => {
    this.halt();
    this.href = address();
    this.documentId = uid();
    this.resolver.clearPointer();
  };
  private moved = () => {
    if (address() !== this.href) this.navigated();
  };
  // The page stays until the destination answers. Until then every click on
  // a link would only send the same request again.
  private leaving = (e: Event) => {
    const { destination, downloadRequest } = e as NavigateEvent;
    if (!e.isTrusted || destination.sameDocument || downloadRequest !== null) return;
    queueMicrotask(() => {
      // The page may have cancelled it or show the destination itself.
      if (e.defaultPrevented || (e.target as Navigation).transition) return;
      if (this.engine.snapshot().state === 'RUNNING') this.halt();
    });
  };
  private watchdog() {
    if (this.watch !== undefined) clearInterval(this.watch);
    this.watch = undefined;
    if (this.disposed || (!this.engine.active && this.tool === 'none' && !this.overlay.connected))
      return;
    // A long wait may outlive an extension update. No worker heartbeat needed.
    this.watch = setInterval(() => {
      if (!this.live()) return;
      if (address() !== this.href) this.navigated();
      else if (!this.overlay.connected) this.lostIndicator();
      else {
        this.overlay.renew();
        if (this.engine.active) this.label();
      }
    }, 1000);
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.listeners.abort();
    this.halt();
  }
  private lostIndicator() {
    if (!this.engine.active && this.tool === 'none') {
      this.watchdog();
      return;
    }
    this.halt();
    this.issue = 'indicator';
    this.badge('error');
  }
  private get text() {
    return pageText[this.locale];
  }
  private badge(value: Badge) {
    if (!this.disposed) void this.bridge.notify({ type: 'badge', value }).catch(() => {});
  }

  private label() {
    const s = this.engine.snapshot();
    this.overlay.label(
      s.state === 'PAUSED'
        ? this.text.paused
        : s.awaiting
          ? this.text.move
          : s.remainingDelayMs > 0
            ? this.text.delay
            : this.background
              ? this.text.background
              : this.text.running,
    );
  }
  private changed(state: State) {
    if (state === 'STOPPING' || !this.live()) return;
    if (state === 'RUNNING' || state === 'PAUSED') {
      const paused = state === 'PAUSED';
      this.overlay.show(
        '',
        [
          {
            label: paused ? this.text.resume : this.text.pause,
            run: () => this.safe(() => (paused ? this.resume() : this.engine.pause())),
          },
          { label: this.text.stop, kind: 'stop', run: () => this.halt() },
        ],
        this.text.moveBar,
      );
      this.label();
      this.badge(paused ? 'pause' : 'on');
    } else {
      this.endBackground();
      this.overlay.clear();
      this.badge(state === 'ERROR' ? 'error' : 'off');
      if (state === 'ERROR' && this.bridge.valid()) this.errorBar();
    }
    this.watchdog();
  }
  private errorBar() {
    this.overlay.show(
      this.text.error,
      [{ label: this.text.dismiss, run: () => this.halt() }],
      this.text.moveBar,
    );
  }

  private safe(fn: () => void) {
    try {
      fn();
    } catch (e) {
      this.fail(problem(e));
    }
  }
  private fail(code: ErrorCode) {
    this.halt();
    this.issue = code;
    this.badge('error');
    if (this.bridge.valid()) this.errorBar();
    this.watchdog();
  }
  private endBackground() {
    if (!this.background) return;
    const runId = this.background.id;
    this.background = undefined;
    if (this.bridge.valid()) void this.bridge.notify({ type: 'ended', runId }).catch(() => {});
  }
  private halt() {
    this.epoch++;
    this.arrival.clear();
    this.engine.stop();
    this.endBackground();
    this.recording?.recorder.discard();
    this.pick = undefined;
    this.recording = undefined;
    this.tool = 'none';
    this.issue = null;
    this.overlay.clear();
    this.badge('off');
    this.watchdog();
  }

  // With the pointer as the target, nothing is clicked on the way to it. The
  // run waits until a hand comes to rest, which is never perfectly still.
  private get away() {
    return this.follows && !this.resolver.hasPointer;
  }
  private arrive(point: Position) {
    if (!this.engine.awaiting) return;
    const { spot } = this;
    if (spot && Math.hypot(point.x - spot.x, point.y - spot.y) <= 4) return;
    this.spot = point;
    this.arrival.at(this.clock.now() + 300, () => {
      this.engine.cursorReady();
      this.label();
    });
  }
  private leave() {
    this.resolver.leave();
    this.arrival.clear();
    this.spot = undefined;
  }
  private out = (e: PointerEvent) => {
    if (e.isTrusted && !e.relatedTarget && e.pointerType !== 'touch') this.leave();
  };
  private move = (e: PointerEvent) => {
    if (!e.isTrusted) return;
    if (e.target instanceof Element && this.overlay.owns(e.target)) {
      this.leave();
      return;
    }
    const point = { x: e.clientX, y: e.clientY };
    if ((this.pick || this.engine.active) && !this.live()) return;
    this.resolver.move(point);
    this.arrive(point);
    if (this.pick) {
      try {
        const hit = this.resolver.hit(point);
        this.overlay.mark(
          [point],
          this.pick.kind === 'element' ? this.resolver.outline(hit) : undefined,
        );
      } catch {
        this.overlay.mark([]);
      }
    }
  };

  // A click taken by the picker or by our controls may be half of a double
  // click. By its second press they can be gone, and the browser would hand
  // that press to whatever lies below.
  private take(e: MouseEvent) {
    if (e.detail) this.taken = { x: e.clientX, y: e.clientY, at: e.timeStamp };
  }
  private rest(e: MouseEvent): boolean {
    const { taken } = this;
    if (!taken) return false;
    const same = Math.hypot(e.clientX - taken.x, e.clientY - taken.y) <= 5;
    if (same && (e.detail > 1 || e.timeStamp - taken.at < 500)) {
      taken.at = e.timeStamp;
      return true;
    }
    this.taken = undefined;
    return false;
  }

  // Enter or Space on a focused control carries no position. Use its middle.
  private middle(e: Event) {
    const [control] = e.composedPath();
    requireThat(e.target instanceof Element && control instanceof Element, 'missing');
    const box = control.getClientRects()[0] ?? control.getBoundingClientRect();
    const hit = this.resolver.hit({ x: box.left + box.width / 2, y: box.top + box.height / 2 });
    requireThat(e.target.contains(outermost(hit.node)), 'blocked');
    return hit;
  }

  private choose(e: MouseEvent, config: Pick) {
    this.take(e);
    this.guard();
    const hit = e.detail ? this.resolver.hit({ x: e.clientX, y: e.clientY }) : this.middle(e);
    const spec = config.kind === 'point' ? pointAt(hit) : this.resolver.identify(hit);
    this.pick = undefined;
    this.commit(
      { type: 'picked', stamp: config.stamp, spec, replace: config.replace },
      config.markers ? spec : undefined,
    );
  }
  private capture(e: MouseEvent, recorder: Recorder) {
    this.guard();
    let note = '';
    try {
      recorder.capture(e, this.clock.now());
    } catch (error) {
      // The page has this click anyway. Do not lose the others with it.
      if (!(error instanceof Fault)) throw error;
      note = ' · ' + this.text.skipped;
    }
    if (recorder.count === 1) this.overlay.enableSave(true);
    this.overlay.label(
      recorder.full ? this.text.full : this.text.record + ' · ' + recorder.count + note,
    );
  }
  private mouse = (e: Event) => {
    if (!e.isTrusted || !(e instanceof MouseEvent)) return;
    if (e.target instanceof Element && this.overlay.owns(e.target)) {
      if (e.type === 'click') this.take(e);
      return;
    }
    const press = this.overlay.inertPress(e);
    if (press) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.type === 'click' && e.button === 0) {
        this.take(e);
        press();
      }
      return;
    }
    if (this.tool !== 'none' && !this.live()) return;
    const { pick, recording } = this;
    if (pick || this.rest(e)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (pick && e.type === 'click' && e.button === 0) this.safe(() => this.choose(e, pick));
    } else if (
      recording &&
      this.tool === 'record' &&
      (e.type === 'click' || e.type === 'auxclick')
    ) {
      this.safe(() => this.capture(e, recording.recorder));
    }
  };

  private commit(report: Report, spec?: TargetSpec) {
    const epoch = this.epoch;
    this.tool = 'saving';
    this.overlay.show(this.text.saving, [], this.text.moveBar);
    void this.bridge
      .notify(report)
      .then(() => {
        if (epoch !== this.epoch) return;
        this.recording = undefined;
        this.halt();
        if (spec) {
          this.overlay.mark([]);
          this.overlay.hideBar();
          this.watchdog();
          this.overlay.follow(() => {
            try {
              this.overlay.mark([this.resolver.resolve(spec)]);
            } catch {
              this.overlay.mark([]);
            }
          });
        }
      })
      .catch((e) => {
        if (epoch === this.epoch) this.fail(problem(e));
      });
  }

  private resume() {
    this.guard();
    this.engine.resume(this.away);
  }

  private review(targets: Target[]): boolean {
    const review = this.resolver.review(targets);
    if (!review) return false;
    this.tool = 'review';
    this.overlay.show(
      this.text.review,
      [
        {
          label: this.text.confirm,
          kind: 'main',
          run: () =>
            this.safe(() => {
              this.guard();
              review.accept();
              this.halt();
            }),
        },
        { label: this.text.cancel, run: () => this.halt() },
      ],
      this.text.moveBar,
    );
    const layout = () => this.safe(() => this.overlay.mark(review.hits));
    layout();
    if (this.tool !== 'review') return true;
    this.overlay.follow(layout);
    this.badge('pick');
    this.watchdog();
    return true;
  }

  private finish() {
    const r = this.recording;
    requireThat(this.tool === 'record' && r, 'empty');
    this.guard();
    const macro = r.recorder.save(
      this.text.macro + ' ' + new Date().toLocaleTimeString(this.locale),
    );
    this.commit({ type: 'recorded', stamp: r.action.stamp, macro });
  }

  private begin(action: Extract<Action, { op: 'start' | 'background' | 'pick' | 'record' }>) {
    requireThat(!document.hidden, 'inactive');
    this.halt();
    this.locale = action.locale;
    this.href = address();
    if (action.op === 'start' || action.op === 'background') {
      if (action.op === 'background') {
        const point = fixedPoint(action.profile);
        requireThat(point);
        // Pin the original hit while the user can still inspect the page, even
        // with a start delay. Never transfer unattended clicks to another node.
        this.background = {
          id: action.runId,
          node: new WeakRef(this.resolver.resolve(point).node),
        };
      }
      const targets = programTargets(action.profile);
      if (this.review(targets)) return;
      this.marks = action.profile.markers;
      this.follows = targets.some((t) => t.spec.kind === 'cursor');
      this.spot = undefined;
      this.engine.start(action.profile, this.away);
    } else if (action.op === 'pick') {
      this.tool = 'pick';
      this.pick = action;
      this.overlay.show(
        this.text[action.kind],
        [{ label: this.text.cancel, run: () => this.halt() }],
        this.text.moveBar,
      );
      this.badge('pick');
    } else {
      this.tool = 'record';
      this.recording = { recorder: new Recorder(this.resolver), action };
      this.overlay.show(
        this.text.record + ' · 0',
        [
          { label: this.text.finish, run: () => this.safe(() => this.finish()), kind: 'main' },
          { label: this.text.cancel, run: () => this.halt() },
        ],
        this.text.moveBar,
        true,
      );
      this.badge('rec');
    }
    this.watchdog();
  }

  status(): Status {
    const stats = this.engine.snapshot();
    return {
      backgroundId: this.background?.id ?? null,
      documentId: this.documentId,
      stats,
      issue: this.issue ?? stats.error,
      tool: this.tool,
      recorded: this.recording?.recorder.count ?? 0,
    };
  }

  run(message: Command): Status {
    requireThat(!this.disposed, 'disconnected');
    this.moved();
    const { id, action, documentId, expires } = message;
    requireThat(documentId === null || documentId === this.documentId, 'navigation');
    if (this.seen.has(id)) return this.status();
    // The user has been told that a stuck page did not answer. A request that
    // waited in its queue may still end something, but never begin it.
    if (['start', 'background', 'pick', 'record', 'resume'].includes(action.op))
      requireThat(Date.now() <= expires, 'cancelled');
    if (this.seen.size >= 128) {
      const first = this.seen.values().next().value;
      if (first) this.seen.delete(first);
    }
    this.seen.add(id);
    switch (action.op) {
      case 'start':
      case 'background':
      case 'pick':
      case 'record':
        requireThat(!this.engine.active && this.tool === 'none', 'busy');
        try {
          this.begin(action);
        } catch (error) {
          // A shortcut has no caller UI. Keep the specific preparation
          // failure in status and clear any partially mounted session.
          this.fail(problem(error));
          throw error;
        }
        break;
      case 'resume':
        this.resume();
        break;
      case 'pause':
        this.engine.pause();
        break;
      case 'stopBackground':
        if (action.runId === this.background?.id) this.halt();
        break;
      case 'stop':
        this.halt();
        break;
      case 'clear':
        if (documentId === null) this.navigated();
        else this.halt();
        break;
      case 'reset':
        this.engine.reset();
        break;
      case 'finish':
        this.finish();
        break;
      case 'status':
        break;
      default:
        throw new Fault('invalid');
    }
    return this.status();
  }
}
