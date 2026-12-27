import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { JSDOM } from 'jsdom';

const pages = [
  ...readdirSync('.').filter((p) => p.endsWith('.md')),
  ...readdirSync('docs', { recursive: true })
    .filter((p) => p.endsWith('.md'))
    .map((p) => join('docs', p)),
  join('desktop', 'README.md'),
  join('desktop', 'CHANGELOG.md'),
];
let links = 0;
for (const page of pages) {
  const md = readFileSync(page, 'utf8');
  for (const match of md.matchAll(/\]\(([^)\s]+)\)|<img [^>]*?src="([^"]+)"/g)) {
    const url = match[1] ?? match[2];
    if (/^https?:\/\//.test(url)) continue;
    const [target, fragment] = url.split('#');
    const file = target ? resolve(dirname(page), decodeURIComponent(target)) : resolve(page);
    const local = relative('.', file);
    assert(!local.startsWith('..') && existsSync(file), page + ' links to ' + url);
    if (fragment && file.endsWith('.md')) {
      const contents = readFileSync(file, 'utf8');
      const ids = [...contents.matchAll(/^#+\s+(.+)$/gm)].map(([, h]) =>
        h
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s_-]/gu, '')
          .replaceAll(' ', '-'),
      );
      assert(ids.includes(fragment), page + ' missing anchor ' + url);
    }
    links++;
  }
}
const { version: current } = JSON.parse(readFileSync('package.json', 'utf8'));
const [, windows] = /^version = "(.+)"$/m.exec(readFileSync('desktop/Cargo.toml', 'utf8'));
for (const page of [join('docs', 'desktop', 'USER_GUIDE.md'), 'README.md']) {
  const content = readFileSync(page, 'utf8');
  for (const [, version] of content.matchAll(/OpenClick-([\d.]+)-windows/g))
    assert.equal(version, windows, page + ' names an old installer');
}
for (const name of ['README.md', 'README.es.md', 'README.ca.md']) {
  const content = readFileSync(name, 'utf8');
  for (const [, version] of content.matchAll(/OpenClick-([\d.]+)-(?:chromium|firefox)/g))
    assert.equal(version, current, name + ' names an old package');
  for (const item of [
    'chromium.zip',
    'firefox-unsigned.xpi',
    'Fast. Free. Open Source.',
    'pnpm install --frozen-lockfile',
  ])
    assert(content.includes(item), name + ' missing ' + item);
}
const imageNames = [
  'promo-440x280.png',
  'promo-1400x560.png',
  ...['en', 'es', 'ca'].map((locale) => 'panel-' + locale + '.png'),
  ...['chrome', 'firefox'].flatMap((browser) =>
    ['clicker', 'sequence', 'dark-es', 'light-ca', 'recording', 'macro'].map(
      (key) => browser + '-' + key + '.png',
    ),
  ),
  ...['running', 'choose', 'pointer', 'sequence'].flatMap((what) =>
    ['en', 'es', 'ca'].map((locale) => 'windows-' + what + '-' + locale + '.png'),
  ),
];
for (const name of imageNames) assert(existsSync(join('docs/images', name)), name);
for (const name of readdirSync('docs/images')) {
  if (!name.endsWith('.png')) continue;
  const png = readFileSync(join('docs/images', name));
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', name);
  const size = png.readUInt32BE(16) + 'x' + png.readUInt32BE(20);
  if (name.startsWith('promo-')) assert.equal(name, 'promo-' + size + '.png');
  else if (name.startsWith('panel-')) assert.equal(png.readUInt32BE(16), 394);
  else {
    // The store of Microsoft takes nothing smaller than 1366x768.
    assert.equal(size, name.startsWith('windows-') ? '1440x810' : '1280x800', name);
    assert.equal(png[25], 2, 'store screenshot must be RGB');
  }
}
const load = (name) => JSON.parse(readFileSync(join('docs/evidence', name + '.json'), 'utf8'));
const cases = (prefix) => {
  const unit = load(prefix + 'vitest');
  const count = unit.files.reduce((n, f) => n + f.cases.length, 0);
  assert(count > 0 && unit.tests === count && unit.passed === count);
  assert(!unit.failed && !unit.pending);
  for (const file of unit.files) {
    assert(existsSync(file.file));
    assert(file.cases.every((c) => c.result === 'passed'));
  }
  const { total, ...sources } = load(prefix + 'coverage');
  for (const metric of ['lines', 'statements', 'functions', 'branches']) {
    for (const k of ['total', 'covered'])
      assert.equal(
        total[metric][k],
        Object.values(sources).reduce((n, f) => n + f[metric][k], 0),
      );
  }
  return count;
};
for (const [prefix, audit] of [
  ['', 'popup-audit'],
  ['1.1.0/', 'across-audit'],
]) {
  const count = cases(prefix);
  const { tests } = load(prefix + audit);
  assert.equal(tests.length, prefix ? 30 : 186);
  const names = new Set(tests.map((t) => t.name));
  const views = new Set(tests.map((t) => [t.name, t.locale, t.theme].join('/')));
  assert.equal(tests.length, views.size);
  for (const view of names)
    for (const locale of ['en', 'es', 'ca'])
      for (const theme of ['light', 'dark']) assert(views.has([view, locale, theme].join('/')));
  for (const row of tests) {
    assert(
      !row.unlabeled &&
        !row.overflow.length &&
        !row.clipped &&
        !row.violations.length &&
        row.configScroll <= 1,
    );
    assert(row.controls > 0 && row.checks > 0);
  }
  console.log(count + ' local cases and ' + tests.length + ' browser scans in archived evidence.');
}
console.log(cases('1.2.0/') + ' local cases in the evidence of 1.2.0.');
console.log(pages.length + ' documents, ' + links + ' local links, image dimensions checked.');

// An HTML edit can invalidate a saved structural path. Check the actual shipped
// example against the local fixture, without evaluating the page scripts.
const { window } = new JSDOM(readFileSync('fixtures/index.html', 'utf8'));
const example = JSON.parse(readFileSync('docs/examples/Lab-AAB.json', 'utf8'));
assert.equal(example.format, 'OpenClick');
assert.equal(example.schema, 1);
const { mode, targets, sequence } = example.profile;
assert.equal(mode, 'sequence');
assert.equal(targets.length, 2);
assert.equal(sequence.loops, 2);
const pads = new Map();
for (const { id, spec } of targets) {
  assert.equal(spec.kind, 'element');
  const node = spec.path.reduce((parent, i) => parent.children[i], window.document.documentElement);
  assert(node && node.matches('button.pad'));
  assert.equal(node.localName, spec.tag);
  pads.set(id, node.id);
}
assert.deepEqual([...pads.values()], ['a', 'b']);
const instructions = sequence.steps.map((step) => {
  if (step.kind === 'wait') return step.ms;
  assert.equal(step.kind, 'click');
  return [pads.get(step.targetId), step.repeat];
});
assert.deepEqual(instructions, [['a', 2], 350, ['b', 1]]);
window.close();
console.log('Lab example resolves both buttons and describes two AAB loops.');

const archived = {
  primary: {
    chrome: load('chrome-matrix').meta.version,
    firefox: load('firefox-matrix').meta.version,
  },
  minimum: { chrome: '120.0.6099.109', firefox: '142.0' },
};
const latest = {
  primary: { chrome: '160.0.8195.19', firefox: '162.0' },
  minimum: { chrome: '120.0.6099.109', firefox: '142.0.1' },
};
const textLog = (name) => {
  const log = readFileSync('docs/evidence/' + name + '.txt', 'utf8').trim();
  assert.doesNotMatch(log, /Error:|Failed:|Unhandled/);
  return log;
};
// The number of confirmed results in each group. 1.2.0 has four more kinds.
const before = { check: 3, e2e: 9, profiles: 5, editors: 3, surfaces: 3, lifecycle: 7 };
const after = { ...before, e2e: 10, surfaces: 4, lifecycle: 9 };
for (const [file, version, counts] of [
  ['native', archived.primary, before],
  ['native-minimum', archived.minimum, before],
  ['1.1.0/native', archived.primary, before],
  ['1.2.0/native', latest.primary, after],
  ['1.2.0/native-minimum', latest.minimum, after],
]) {
  const native = textLog(file).split(/^▶ /m).slice(1);
  const records = new Map(
    native.map((block) => {
      const [name, build, ...lines] = block.trim().split('\n');
      return [name, { build, lines }];
    }),
  );
  for (const [family, expected] of Object.entries(version)) {
    const groups = { ...counts };
    // Only Chromium can reload an extension in place.
    if (family === 'chrome') groups.lifecycle++;
    assert.equal(records.size, Object.keys(groups).length * 2);
    assert.equal(native.length, records.size);
    for (const [suite, n] of Object.entries(groups)) {
      const label = suite + ' · ' + family;
      const record = records.get(label);
      assert.equal(record.build.split(' ')[0], expected, label);
      if (suite === 'check') {
        const metrics = record.lines.map((line) => line.split(' ').map(Number));
        assert.deepEqual(
          metrics.map((row) => row[0]),
          [10, 100, 1000],
        );
        for (const row of metrics) {
          assert.equal(row.length, 5);
          assert(row.every((v) => Number.isFinite(v) && v > 0));
          assert(row[4] >= row[3]);
        }
      } else {
        const messages = record.lines.filter((line) => line.startsWith('✓ '));
        assert.equal(new Set(messages).size, n, label);
        assert.equal(messages.length, n, label);
        if (suite === 'lifecycle') {
          assert(
            record.lines.some((line) =>
              line.startsWith(
                family === 'chrome' ? 'Chromium extension reload ' : 'Firefox uninstall ',
              ),
            ),
          );
        }
      }
    }
  }
  console.log(native.length, file, 'installed groups, versions and expected results checked.');
}
for (const [dir, versions] of [
  ['', archived],
  ['1.2.0/', latest],
]) {
  for (const [scope, version] of Object.entries(versions)) {
    const suffix = scope === 'primary' ? '' : '-minimum';
    const ff = textLog(dir + 'background' + suffix).split('\n');
    assert.equal(ff[0], 'Firefox ' + version.firefox);
    for (const [i, name] of ['before', 'idle', 'after'].entries()) {
      assert(ff[i + 1].startsWith(name + ' Background script '));
      assert.match(ff[i + 1], i === 1 ? /stopped$/i : /running$/i);
      if (dir) continue;
      const image = readFileSync('docs/evidence/firefox/' + name + suffix + '.png');
      assert.equal(image.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      assert(image.readUInt32BE(16) > 600 && image.readUInt32BE(20) < 40);
    }
    const [before, idle, after] = ff[4].split(' ').slice(-3).map(Number);
    assert(before >= 3 && idle > before + 200 && after >= idle + 4);
    assert(ff[5].startsWith('✓ '));
  }
  const restart = textLog(dir + 'restart').split('\n');
  assert.equal(restart[0], 'chrome ' + versions.primary.chrome);
  assert.equal(restart.filter((r) => r.startsWith('✓ ')).length, 3);
  assert(restart[2].includes('zero actions'));
  const disable = textLog(dir + 'disable').split('\n');
  for (const [i, [family, version]] of Object.entries(versions.primary).entries()) {
    const idx = 4 * i;
    assert.equal(disable[idx], family + ' ' + version);
    assert(disable[idx + 1].endsWith('accepts input false'));
    assert(disable[idx + 2].startsWith('✓ disabled during visible playback'));
    assert(disable[idx + 3].startsWith('✓ re-enabling did not restart playback'));
  }
  console.log('Background status rows, restart and reactivation records checked.');
  const targetLog = textLog(dir + 'targets');
  for (const [family, version] of Object.entries(versions.primary)) {
    assert(targetLog.includes(family + ' ' + version + '\n✓ fixed document point'));
    assert(targetLog.includes('Lab-AAB.json ' + family + ' ' + version));
  }
  for (const state of [
    'covered',
    'hidden',
    'disabled',
    'inert',
    'transparent',
    'aria-disabled',
    'removed',
  ]) {
    const rows = targetLog
      .split('\n')
      .filter((line) => line.startsWith('✓ ' + state + ' during playback'));
    assert.equal(rows.length, 2);
    assert(rows.every((line) => line.endsWith('no automatic restart')));
  }
  assert.equal(
    targetLog.split('explicit start, AABAAB with wait in both loops, 4 on A and 2 on B').length - 1,
    2,
  );
  for (const [scope, version] of Object.entries(versions)) {
    const lines = textLog(dir + (scope === 'primary' ? 'files' : 'files-minimum')).split('\n');
    const expected = ['empty', 'truncated', 'encoding', 'schema', 'unknown-key', 'size'];
    for (const [family, build] of Object.entries(version)) {
      assert.equal(lines.shift(), family + ' ' + build);
      for (const name of expected)
        assert.equal(lines.shift(), '✓ ' + name + ' rejected in the native file flow, no actions');
      assert.equal(lines.shift(), '✓ stepped to 1951–2000, edited step 2000, exact replay BBB');
    }
    assert.equal(lines.length, 0);
  }
  console.log('Target restoration, example, invalid files and long editor results checked.');
  const shortcuts = textLog(dir + 'shortcuts').split('\n');
  const mixed = textLog(dir + 'sequence').split('\n');
  const conflict = textLog(dir + 'conflict').split('\n');
  for (const [family, version] of Object.entries(versions.primary)) {
    for (const record of [shortcuts, mixed, conflict])
      assert.equal(record.shift(), family + ' ' + version);
    assert(shortcuts.shift().startsWith('✓ Manage shortcuts opened '));
    assert(shortcuts.shift().startsWith('✓ Ctrl+Shift+9 shown in the popup'));
    for (let i = 0; i < 3; i++) {
      const gaps = mixed.shift().split(' ').slice(-3).map(Number);
      for (const [j, gap] of gaps.entries()) assert(Math.abs(gap - [220, 420, 110][j]) < 80);
    }
    assert(mixed.shift().startsWith('✓ middle A, right B, two left overrides on A'));
    assert(mixed.shift().startsWith('✓ pause in a 1200 ms wait'));
    assert(conflict.shift().startsWith('✓ stale approval in the review tab rejected'));
    const replay = conflict.shift();
    assert(replay.startsWith('✓ reload and cancel, explicit start retained point A'));
    assert(Math.abs(Number(replay.split(' ').at(-1)) - 19) < 3);
  }
  for (const record of [shortcuts, mixed, conflict]) assert.equal(record.length, 0);
  console.log('Native shortcut, mixed sequence and conflict results checked.');
}

for (const [dir, versions] of [
  ['1.1.0/', archived],
  ['1.2.0/', latest],
]) {
  for (const [scope, families] of Object.entries(versions)) {
    for (const [family, version] of Object.entries(families)) {
      const lines = textLog(dir + scope + '-' + family).split('\n');
      assert.equal(lines.shift(), family + ' ' + version + ' · fixed point · 10 requested CPS');
      assert(lines.shift().startsWith('✓ cancelled confirmation, zero actions'));
      for (const seconds of [5.1, 42]) {
        const row = lines.shift();
        assert(row.startsWith('✓ ' + seconds + ' s hidden, '));
        const match = row.match(
          /(\d+) actions on A, ([\d.]+) CPS between first and last, zero on B$/,
        );
        assert(match && Number(match[1]) >= 2 && Number(match[2]) > 0);
        if (seconds === 42 && family === 'chrome')
          assert.equal(lines.shift(), '✓ Chromium worker unloaded');
        const stop = lines.shift();
        assert(
          stop.startsWith(
            seconds === 42
              ? '✓ Stop shortcut from a separate tab'
              : '✓ Stop from the other popup, no injection',
          ),
        );
        assert(/count stable at \d+$/.test(stop));
      }
      for (const kind of [
        'foreground return, manual pause',
        'replacement beneath fixed point',
        'original tab navigated',
        'next ordinary start still pauses',
        'exactly 16 actions including background clicks',
      ])
        assert(lines.shift().startsWith('✓ ' + kind));
      assert.equal(lines.length, 0);
    }
  }
}
const soak = textLog('1.1.0/soak-firefox').split('\n');
assert(soak[0].startsWith('firefox ' + archived.primary.firefox));
const minutes = soak[1].split(': ')[1].split(', ').map(Number);
assert.equal(minutes.length, 6);
assert(minutes.every((n) => Number.isInteger(n) && n > 0));
assert(
  soak[2].startsWith('✓ 360 s hidden, ' + minutes.reduce((s, n) => s + n, 0) + ' actions on A, '),
);
assert(soak[2].endsWith('zero on B'));
assert(soak[3].startsWith('✓ Stop shortcut from a separate tab after 360 s, count stable at '));
console.log('Fixed point, isolated second tab, remote stops, limits and six-minute run checked.');

for (const [release, { firefox }] of [
  ['1.1.0', archived.primary],
  ['1.2.0', latest.primary],
]) {
  const transfer = textLog(release + '/upgrade-firefox').split('\n');
  assert.equal(transfer[1], 'firefox ' + firefox + ' · OpenClick 1.0.0 → ' + release);
  assert.equal(transfer.filter((line) => line.startsWith('✓ ')).length, 4);
  assert(transfer[3].endsWith('imported the backup without starting'));
  assert(Math.abs(Number(transfer[4].split('measured ')[1].split(' ')[0]) - 23) < 3);
  assert(transfer[5].endsWith('zero actions in the new tab'));
  const ui = textLog(release + '/interface');
  assert(ui.includes('✓ 186 layout and accessibility scans'));
  assert.equal(ui.match(/remote stop, completion and BG badge/g)?.length, 6);
  console.log('Firefox profile transfer and cross-tab UI checks of ' + release + ' matched.');

  const side = textLog(release + '/window-firefox').split('\n');
  assert(side[0].startsWith('firefox ' + firefox));
  assert(side[1].startsWith('✓ source visible without focus'));
  assert(side[2].match(/^✓ \d+ actions on A, [\d.]+ CPS between first and last$/));
  assert(side[3].startsWith('✓ no actions in either other tab, stop from second window stable'));
}
