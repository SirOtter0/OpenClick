export class Statistics {
  private first = 0;
  private last = 0;
  private count = 0;
  private events = 0;
  private totalLag = 0;
  private maxLag = 0;
  private since = 0;

  reset(at: number): void {
    this.since = at;
    this.count = this.events = this.first = this.last = this.totalLag = this.maxLag = 0;
  }

  sent(at: number, lag: number, events: number): void {
    if (!this.count) this.first = at;
    this.last = at;
    this.count++;
    this.events += events;
    this.totalLag += lag;
    this.maxLag = Math.max(this.maxLag, lag);
  }

  snapshot(elapsed: number, done: boolean) {
    const span = (done ? this.last : elapsed) - this.first;
    return {
      actions: this.count,
      events: this.events,
      elapsedMs: Math.max(0, elapsed - this.since),
      effectiveCps: this.count < 2 || span <= 0 ? 0 : ((this.count - 1) * 1000) / span,
      meanLagMs: this.count ? this.totalLag / this.count : 0,
      maxLagMs: this.maxLag,
    };
  }
}
