import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';

const pages = [
  ...readdirSync('.').filter((p) => p.endsWith('.md')),
  ...readdirSync('docs', { recursive: true })
    .filter((p) => p.endsWith('.md'))
    .map((p) => join('docs', p)),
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
for (const name of ['README.md', 'README.es.md', 'README.ca.md']) {
  const content = readFileSync(name, 'utf8');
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
    assert.equal(size, '1280x800', name);
    assert.equal(png[25], 2, 'store screenshot must be RGB');
  }
}
const load = (name) => JSON.parse(readFileSync(join('docs/evidence', name + '.json'), 'utf8'));
const unit = load('vitest');
const count = unit.files.reduce((n, f) => n + f.cases.length, 0);
assert(count > 0 && unit.tests === count && unit.passed === count);
assert(!unit.failed && !unit.pending);
for (const file of unit.files) {
  assert(existsSync(file.file));
  assert(file.cases.every((c) => c.result === 'passed'));
}
const { total, ...sources } = load('coverage');
for (const metric of ['lines', 'statements', 'functions', 'branches']) {
  for (const k of ['total', 'covered'])
    assert.equal(
      total[metric][k],
      Object.values(sources).reduce((n, f) => n + f[metric][k], 0),
    );
}
const { tests } = load('popup-audit');
const names = new Set(tests.map((t) => t.name));
const cases = new Set(tests.map((t) => [t.name, t.locale, t.theme].join('/')));
assert.equal(tests.length, cases.size);
for (const view of names)
  for (const locale of ['en', 'es', 'ca'])
    for (const theme of ['light', 'dark']) assert(cases.has([view, locale, theme].join('/')));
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
console.log(pages.length + ' documents, ' + links + ' local links, image dimensions checked.');
