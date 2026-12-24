import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, unzipSync } from 'fflate';
import { filesUnder, inspect } from './inspect.mjs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const hashes = [];
mkdirSync('dist', { recursive: true });

function hash(name) {
  const bytes = readFileSync(join('dist', name));
  hashes.push(createHash('sha256').update(bytes).digest('hex') + '  ' + name);
}

function archive(directory, paths, suffix) {
  const data = Object.fromEntries(
    paths.sort().map((file) => {
      assert(!file.startsWith('/') && !file.split('/').includes('..') && !file.includes('\\'));
      const path = join(directory, file);
      assert(lstatSync(path).isFile(), path);
      return [file, new Uint8Array(readFileSync(path))];
    }),
  );
  assert.equal(Object.keys(data).length, paths.length);
  const zip = zipSync(data, { level: 9, mtime: new Date(2026, 0, 1, 0, 0, 0) });
  const name = 'OpenClick-' + version + '-' + suffix;
  writeFileSync(join('dist', name), zip);
  const bytes = new Uint8Array(readFileSync(join('dist', name)));
  assert.deepEqual({ ...unzipSync(bytes) }, data);
  hash(name);
}

for (const family of ['chrome', 'firefox']) {
  const dir = '.output/' + family + '-mv3';
  const files = inspect(dir, family);
  archive(dir, files, family === 'chrome' ? 'chromium.zip' : 'firefox-unsigned.xpi');
}

// A separate, rebuildable review archive. Never sweep a whole checkout,
// the browser profiles, VCS metadata or a developer's local environment.
const sources = [
  'SOURCE.md',
  'THIRD_PARTY.md',
  'LICENSE',
  '.prettierignore',
  '.prettierrc.json',
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.json',
  'wxt.config.ts',
  'vitest.config.ts',
  'eslint.config.js',
];
for (const dir of [
  'src',
  'public',
  'entrypoints',
  'scripts',
  'patches',
  'design',
  'fixtures',
  'tests',
]) {
  for (const name of filesUnder(dir)) {
    assert(
      /^[a-zA-Z0-9_][a-zA-Z0-9_./@-]*\.(?:ts|mjs|js|css|html|png|svg|txt|json|sh|patch)$/.test(
        name,
      ),
      name,
    );
    assert(!name.includes('/.'), name);
    sources.push(dir + '/' + name);
  }
}
archive('.', sources, 'source.zip');
hash('dependencies.json');
writeFileSync('dist/SHA256SUMS', hashes.join('\n') + '\n');
console.log(hashes.join('\n'));
