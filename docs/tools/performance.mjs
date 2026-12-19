import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';

// This independent readback works from the archived microsecond offsets.
// No browser or performance harness is imported. Run from repository root.
const verifyBuild = process.argv.includes('--verify-build');
const order = (numbers) => [...numbers].sort((a, b) => a - b);
const sum = (numbers) => numbers.reduce((a, b) => a + b, 0);
const p = (sorted, fraction) => sorted[Math.ceil(sorted.length * fraction) - 1];
const median = (ns) => p(order(ns), 0.5);
const fmt = (n) => n.toFixed(3);
const min = (ns) => Math.min(...ns);
const max = (ns) => Math.max(...ns);
let series = 0,
  measured = 0,
  actions = 0;

function near(actual, expected, tolerance, field) {
  assert(
    Number.isFinite(actual) &&
      Number.isFinite(expected) &&
      Math.abs(actual - expected) <= tolerance,
    field + ' was ' + actual + ' expected ' + expected,
  );
}
function resources(row) {
  const s = row.samples;
  assert(s.length >= 2);
  assert(
    s.every(
      (x, i) =>
        x.processes > 0 && x.rssMiB > 0 && x.delta >= 0 && (!i || x.elapsed > s[i - 1].elapsed),
    ),
  );
  assert.equal(row.startRssMiB, s[0].rssMiB);
  assert.equal(row.endRssMiB, s.at(-1).rssMiB);
  assert.equal(row.peakRssMiB, max(s.map((x) => x.rssMiB)));
  // getconf CLK_TCK was 100 on the measurement host.
  near(
    row.cpuPercent,
    (1000 * sum(s.map((x) => x.delta))) / (s.at(-1).elapsed - s[0].elapsed),
    0.002,
    'CPU',
  );
}
function check(row, raw, mode) {
  series++;
  const { tag, requested, repeat, times } = raw;
  const desc = tag + ' ' + requested + ' #' + repeat + ' ';
  assert.deepEqual([row.tag, row.requested, row.repeat], [tag, requested, repeat]);
  assert.equal(row.events, times.length);
  assert(times.length > 1 && times[0] === 0);
  assert(times.every((t, i) => Number.isSafeInteger(t) && (!i || t >= times[i - 1])));
  const gaps = times.slice(1).map((t, i) => (t - times[i]) / 1000);
  const sorted = order(gaps);
  const span = times.at(-1) / 1000;
  const rate = (1000 * gaps.length) / span;
  const mean = span / gaps.length;
  const variance = sum(gaps.map((n) => (n - mean) ** 2)) / gaps.length;
  const mae = sum(gaps.map((n) => Math.abs(n - 1000 / requested))) / gaps.length;
  for (const [key, value] of Object.entries({
    spanMs: span,
    cps: rate,
    relativePct: 100 * (rate / requested - 1),
    meanMs: mean,
    sdMs: Math.sqrt(variance),
    p05: p(sorted, 0.05),
    medianMs: p(sorted, 0.5),
    p95: p(sorted, 0.95),
    p99: p(sorted, 0.99),
    maxMs: sorted.at(-1),
    meanAbsoluteErrorMs: mae,
  }))
    near(row[key], value, 0.002, desc + key);
  assert.equal(row.zeroIntervals, gaps.filter((n) => !n).length);
  resources(row);
  if (mode === 'timers') return;
  measured++;
  actions += row.events;
  assert.equal(row.hidden, 0);
  assert(row.teardownMs >= 0);
  assert(row.duration > 0);
  if (tag === 'popup') assert(row.a >= row.events);
  else assert.equal(row.a + row.b, row.events * (tag === 'double' ? 2 : 1));
  assert.equal(row.aux, ['right', 'middle'].includes(tag) ? row.events : 0);
  assert.equal(row.right, tag === 'right' ? row.events : 0);
  assert.equal(row.double, tag === 'double' ? row.events : 0);
  if (tag === 'track' || tag === 'multi') assert(Math.abs(row.a - row.b) <= 1);
  if (tag === 'track') assert(row.events >= 2000);
  if (tag === 'soak') assert(span > 299000);
}
const cases = {
  timers: [['timeout', 'interval', 'task'], [100, 250, 500, 1000], 3],
  matrix: [['visible'], [1, 10, 50, 100, 250, 500, 1000], 5],
  scenarios: [
    ['popup', 'dynamic', 'load', 'right', 'middle', 'double', 'multi', 'track'],
    [100],
    3,
  ],
  soak: [['soak'], [250], 1],
};
function load(family, mode) {
  const prefix = 'docs/evidence/' + family + '-' + mode;
  const { meta, results } = JSON.parse(readFileSync(prefix + '.json', 'utf8'));
  const raw = JSON.parse(gunzipSync(readFileSync(prefix + '.times.json.gz')).toString());
  assert.equal(meta.family, family);
  assert.equal(raw.length, results.length);
  assert.match(meta.commit, /^[a-f0-9]{40}$/);
  assert.match(meta.build, /^[a-f0-9]{64}$/);
  if (mode !== 'timers') {
    assert.equal(meta.release, '1.0.0');
    if (verifyBuild) {
      const ext = family === 'chrome' ? 'chromium.zip' : 'firefox-unsigned.xpi';
      const binary = readFileSync('dist/OpenClick-' + meta.release + '-' + ext);
      assert.equal(createHash('sha256').update(binary).digest('hex'), meta.build);
    }
  }
  results.forEach((row, i) => check(row, raw[i], mode));
  const [tags, rates, count] = cases[mode];
  assert.equal(results.length, tags.length * rates.length * count);
  const groups = [];
  for (const tag of tags)
    for (const rate of rates) {
      const rows = results.filter(
        (r) => r.tag === tag && r.requested === (tag === 'track' ? 200 : rate),
      );
      assert.deepEqual(
        rows.map((r) => r.repeat),
        Array.from({ length: count }, (_, i) => i + 1),
      );
      groups.push(rows);
    }
  if (mode === 'scenarios') {
    assert.equal(meta.hidden.length, 3);
    for (const trial of meta.hidden) {
      assert(trial.before > 0 && trial.duration === 4000);
      assert.equal(trial.before, trial.after);
      assert.equal(trial.before, trial.restored);
    }
  }
  if (mode === 'matrix') {
    assert.equal(meta.idle.length, 3);
    meta.idle.forEach(resources);
  }
  return { meta, groups, results, raw };
}

const lines = [];
const add = (...texts) => lines.push(...texts);
const table = (heads, rows) => {
  const row = (values) => '| ' + values.join(' | ') + ' |';
  add(row(heads), row(heads.map((_, i) => (i ? '---:' : '---'))), ...rows.map(row), '');
};
const get = (rows, key) => rows.map((r) => r[key]);
function tableRates(groups) {
  table(
    [
      'Trial',
      'Set CPS',
      'Runs',
      'Actions',
      'Median CPS',
      'Low',
      'High',
      'Δ %',
      'CPU %',
      'RSS peak MiB',
      'Esc ms',
      'Max Esc ms',
    ],
    groups.map((rows) => {
      const col = (key) => get(rows, key),
        mid = (key) => fmt(median(col(key)));
      return [
        rows[0].tag,
        rows[0].requested,
        rows.length,
        sum(col('events')),
        mid('cps'),
        fmt(min(col('cps'))),
        fmt(max(col('cps'))),
        mid('relativePct'),
        mid('cpuPercent'),
        fmt(max(col('peakRssMiB'))),
        mid('teardownMs'),
        fmt(max(col('teardownMs'))),
      ];
    }),
  );
  table(
    ['Trial', 'Set CPS', 'Mean', 'SD', 'MAE', 'p05', 'p50', 'p95', 'p99', 'Max gap', 'Zero gaps'],
    groups.map((rows) => {
      const pairs = ['meanMs', 'sdMs', 'meanAbsoluteErrorMs', 'p05', 'medianMs', 'p95', 'p99'];
      return [
        rows[0].tag,
        rows[0].requested,
        ...pairs.map((key) => fmt(median(get(rows, key)))),
        fmt(max(get(rows, 'maxMs'))),
        sum(get(rows, 'zeroIntervals')),
      ];
    }),
  );
}

add(
  '# OpenClick 1.0.0 · timing tables',
  '',
  'Generated by [the evidence reader](../tools/performance.mjs) from local event timestamps. See [the methodology](../PERFORMANCE.md). All times are milliseconds. Each central value is the median of independent run summaries. Low and high refer to CPS. Peak memory, maximum gap and maximum stop latency use the worst observed value. Counts are sums. Δ is the signed relative error.',
  '',
);
for (const family of ['chrome', 'firefox']) {
  const timers = load(family, 'timers');
  const matrix = load(family, 'matrix');
  const stress = load(family, 'scenarios');
  const soak = load(family, 'soak');
  const { meta } = matrix;
  for (const sample of [soak, stress]) {
    for (const key of [
      'release',
      'build',
      'commit',
      'version',
      'os',
      'cpu',
      'logical',
      'cpuMax',
      'memoryMax',
      'viewport',
    ])
      assert.deepEqual(sample.meta[key], meta[key]);
  }
  add(
    '## ' + (family === 'chrome' ? 'Chromium' : 'Firefox') + ' ' + meta.version,
    '',
    'Build from `' +
      meta.commit +
      '`. Package SHA-256 `' +
      meta.build +
      '`. Lab viewport ' +
      meta.viewport.slice(0, 2).join(' × ') +
      ' at device scale ' +
      meta.viewport[2] +
      '.',
    '',
    '### Visible tab, closed popup',
    '',
    'Before selection the median of three idle four-second samples was ' +
      fmt(median(get(meta.idle, 'cpuPercent'))) +
      '% CPU. Maximum aggregate browser RSS during those samples was ' +
      fmt(max(get(meta.idle, 'peakRssMiB'))) +
      ' MiB.',
    '',
  );
  tableRates(matrix.groups);
  add('### Scenarios', '');
  tableRates(stress.groups);
  add('### Hidden tab', '');
  table(
    ['Attempt', 'Before', 'After 4 s hidden', 'After 1 s back'],
    stress.meta.hidden.map((r, i) => [i + 1, r.before, r.after, r.restored]),
  );
  add('### Five-minute run', '');
  tableRates(soak.groups);
  const s = soak.results[0];
  add(
    'Starting RSS ' +
      fmt(s.startRssMiB) +
      ' MiB, ending RSS ' +
      fmt(s.endRssMiB) +
      ' MiB. Times below are relative to the first received event. A small tail beyond 300 s, if any, remains in the overall calculation.',
    '',
  );
  table(
    ['Minute', 'Actions', 'CPS', 'p95 gap', 'RSS peak MiB'],
    Array.from({ length: 5 }, (_, i) => {
      const start = i * 60000,
        end = start + 60000;
      const t = soak.raw[0].times.filter((v) => v >= start * 1000 && v < end * 1000);
      const gaps = order(t.slice(1).map((v, j) => (v - t[j]) / 1000));
      const rss = s.samples
        .filter((row) => row.elapsed >= start && row.elapsed < end)
        .map((row) => row.rssMiB);
      assert(t.length > 1 && rss.length);
      return [
        i + 1,
        t.length,
        fmt((1e6 * (t.length - 1)) / (t.at(-1) - t[0])),
        fmt(p(gaps, 0.95)),
        fmt(max(rss)),
      ];
    }),
  );
  add(
    '### Standalone timer comparison',
    '',
    'Each cell group has three runs in the fixture, without extension dispatch. Reference commit `' +
      timers.meta.commit +
      '`.',
    '',
  );
  table(
    ['Primitive', 'Set Hz', 'Median Hz', 'Δ %', 'Median gap', 'p95 gap', 'CPU %', 'RSS peak MiB'],
    timers.groups.map((rows) => [
      rows[0].tag,
      rows[0].requested,
      ...['cps', 'relativePct', 'medianMs', 'p95', 'cpuPercent'].map((key) =>
        fmt(median(get(rows, key))),
      ),
      fmt(max(get(rows, 'peakRssMiB'))),
    ]),
  );
  add('### Data files', '');
  for (const mode of Object.keys(cases)) {
    const name = family + '-' + mode;
    add(
      '- [' +
        name +
        '.json](' +
        name +
        '.json) and [timestamp offsets](' +
        name +
        '.times.json.gz)',
    );
  }
  add('');
}
assert.equal(series, 192);
assert.equal(measured, 120);
add(
  'Validated ' +
    series +
    ' series including ' +
    measured +
    ' installed-extension runs with ' +
    actions +
    ' measured logical actions. Idle and tab-visibility samples are separate.',
);
console.log(lines.join('\n'));
