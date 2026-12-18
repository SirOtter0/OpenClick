import type { Clock } from '../src/core/clock';
export class FakeClock implements Clock {
  time = 0;
  pending = new Map<() => void, number>();
  now = () => this.time;
  after = (ms: number, fn: () => void) => {
    this.pending.set(fn, this.time + ms);
    return () => {
      this.pending.delete(fn);
    };
  };
  advance(delta: number) {
    const end = this.time + delta;
    for (let i = 0; i < 100_000; i++) {
      const event = [...this.pending].sort((a, b) => a[1] - b[1])[0];
      if (!event || event[1] > end) {
        this.time = Math.max(end, this.time);
        return;
      }
      this.time = Math.max(event[1], this.time);
      this.pending.delete(event[0]);
      event[0]();
    }
    throw new Error('Unbounded timer work');
  }
}
