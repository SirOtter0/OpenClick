import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { zipSync, unzipSync } from 'fflate';
import { inspect } from './inspect.mjs';

const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const hashes = [];
mkdirSync('dist', { recursive: true });
for (const family of ['chrome', 'firefox']) {
  const dir = `.output/${family}-mv3`;
  const files = inspect(dir, family);
  const data = Object.fromEntries(
    files.map((path) => [path, new Uint8Array(readFileSync(`${dir}/${path}`))]),
  );
  const zip = zipSync(data, { level: 9, mtime: new Date(2026, 0, 1, 0, 0, 0) });
  const name = `OpenClick-${version}-${family === 'chrome' ? 'chromium.zip' : 'firefox-unsigned.xpi'}`;
  writeFileSync(`dist/${name}`, zip);
  const bytes = new Uint8Array(readFileSync(`dist/${name}`));
  assert.deepEqual({ ...unzipSync(bytes) }, data);
  hashes.push(createHash('sha256').update(bytes).digest('hex') + '  ' + name);
}
writeFileSync('dist/SHA256SUMS', hashes.join('\n') + '\n');
console.log(hashes.join('\n'));
