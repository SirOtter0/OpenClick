import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
const hz = Number(execFileSync('getconf', ['CLK_TCK'], { encoding: 'utf8' }));
const pageSize = Number(execFileSync('getconf', ['PAGESIZE'], { encoding: 'utf8' }));

function read(pid) {
  try {
    const stat = fs.readFileSync('/proc/' + pid + '/stat', 'utf8');
    const parts = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
    return {
      pid,
      ppid: Number(parts[1]),
      cpu: Number(parts[11]) + Number(parts[12]),
      rss: (Number(parts[21]) * pageSize) / 2 ** 20,
    };
  } catch {
    return undefined;
  }
}

function tree(pid) {
  const nodes = fs
    .readdirSync('/proc')
    .filter((s) => /^\d+$/.test(s))
    .map((s) => read(Number(s)))
    .filter(Boolean);
  const result = [];
  function add(current) {
    const item = nodes.find((row) => row.pid === current);
    if (!item) return;
    result.push(item);
    for (const node of nodes) if (node.ppid === current) add(node.pid);
  }
  add(pid);
  return result;
}
const f = (n) => Math.round(n * 1000) / 1000;

export function measure(pid) {
  const rows = [];
  const start = performance.now();
  let last = 0;
  let counts = new Map();
  function sample() {
    const processes = tree(pid);
    const elapsed = performance.now() - start;
    const now = new Map(processes.map((p) => [p.pid, p.cpu]));
    const delta = processes.reduce(
      (sum, p) => sum + Math.max(0, p.cpu - (counts.get(p.pid) ?? p.cpu)),
      0,
    );
    rows.push({
      elapsed: f(elapsed),
      rssMiB: f(processes.reduce((sum, p) => sum + p.rss, 0)),
      cpu: counts.size ? f((100 * delta * 1000) / (hz * (elapsed - last))) : 0,
      processes: processes.length,
      delta,
    });
    counts = now;
    last = elapsed;
  }
  sample();
  const timer = setInterval(sample, 1000);
  return () => {
    clearInterval(timer);
    sample();
    const rss = rows.map((s) => s.rssMiB);
    return {
      cpuPercent: f(
        (100000 * rows.reduce((v, r) => v + r.delta, 0)) / hz / (last - rows[0].elapsed),
      ),
      startRssMiB: rss[0],
      endRssMiB: rss.at(-1),
      peakRssMiB: Math.max(...rss),
      samples: rows,
    };
  };
}
export function percentile(values, percent) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(percent * sorted.length) - 1];
}
export function distribution(times, requested) {
  if (times.length < 2) throw new Error('Insufficient samples');
  const elapsed = times.at(-1) - times[0];
  const cps = (1000 * (times.length - 1)) / elapsed;
  const intervals = times.slice(1).map((t, i) => t - times[i]);
  const mean = elapsed / intervals.length;
  const sd = Math.sqrt(intervals.reduce((sum, t) => sum + (t - mean) ** 2, 0) / intervals.length);
  return {
    cps: f(cps),
    relativePct: f(100 * (cps / requested - 1)),
    meanMs: f(mean),
    sdMs: f(sd),
    p05: f(percentile(intervals, 0.05)),
    medianMs: f(percentile(intervals, 0.5)),
    p95: f(percentile(intervals, 0.95)),
    p99: f(percentile(intervals, 0.99)),
    maxMs: f(intervals.reduce((a, b) => Math.max(a, b), 0)),
    zeroIntervals: intervals.filter((t) => !t).length,
    meanAbsoluteErrorMs: f(
      intervals.reduce((sum, t) => sum + Math.abs(t - 1000 / requested), 0) / intervals.length,
    ),
    spanMs: f(elapsed),
    events: times.length,
  };
}
