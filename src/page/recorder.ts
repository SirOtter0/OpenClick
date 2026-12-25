import { LIMITS, newTarget, requireThat, uid } from '../core/model';
import type { Button, Macro, Step, Target } from '../core/model';
import { outermost, sensitive, type Resolver } from './targets';
import type { Hit } from './targets';

export class Timeline {
  private readonly targets: Target[] = [];
  private readonly steps: Step[] = [];
  private readonly positions = new WeakMap<Element, Target[]>();
  private previous: number | undefined;
  private total = 0;
  private sealed = false;
  constructor(protected readonly resolver: Resolver) {}
  get count() {
    return this.total;
  }
  get full() {
    return this.sealed;
  }

  append(hit: Hit, button: Button, now: number, double: boolean) {
    if (this.sealed) return;
    const { x, y } = hit;
    const node = outermost(hit.node);
    const matches = this.positions.get(node) ?? [];
    const rect = node.getBoundingClientRect();
    const known = matches.find(
      ({ spec }) =>
        spec.kind === 'element' &&
        Math.abs(rect.left + spec.u * rect.width - x) < 3 &&
        Math.abs(rect.top + spec.v * rect.height - y) < 3,
    );
    const previous = this.steps.at(-1);
    if (
      double &&
      button === 'left' &&
      known &&
      previous?.kind === 'click' &&
      previous.button === 'left' &&
      previous.targetId === known.id
    ) {
      previous.button = 'double';
      return;
    }
    if (
      this.steps.length + 2 > LIMITS.steps ||
      (!known && this.targets.length === LIMITS.targets)
    ) {
      this.sealed = true;
      return;
    }
    const gap = this.previous === undefined ? 0 : Math.max(1, Math.round(now - this.previous));
    requireThat(gap <= LIMITS.interval, 'range');
    const target = known ?? newTarget(this.resolver.identify(hit));
    if (!known) {
      this.targets.push(target);
      matches.push(target);
      this.positions.set(node, matches);
    }
    if (gap) this.steps.push({ kind: 'wait', ms: gap });
    this.steps.push({ kind: 'click', targetId: target.id, button, intervalMs: null, repeat: 1 });
    this.previous = now;
    this.total++;
  }
  save(name: string): Macro {
    requireThat(this.total > 0, 'empty');
    return { id: uid(), name, steps: this.steps, targets: this.targets, loops: 1 };
  }
  discard() {
    for (const t of this.targets) this.resolver.forget(t.spec);
  }
}

// The only entry point wired to page events. A fault names a click that is
// left out. It does not end the recording.
export class Recorder extends Timeline {
  capture(event: MouseEvent, now: number) {
    if (
      !event.isTrusted ||
      this.full ||
      !['click', 'auxclick'].includes(event.type) ||
      event.detail < 1 ||
      event.button < 0 ||
      event.button > 2
    )
      return;
    requireThat(
      !event.composedPath().some((el) => el instanceof Element && sensitive(el)),
      'sensitive',
    );
    const hit = this.resolver.hit({ x: event.clientX, y: event.clientY });
    requireThat(outermost(hit.node) === event.target, 'blocked');
    const button: Button = event.button === 2 ? 'right' : event.button === 1 ? 'middle' : 'left';
    this.append(hit, button, now, event.detail === 2);
  }
}
