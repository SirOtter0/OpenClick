// Puts the installer and its digest in dist/, with the program that cargo has built before.
// node installer.mjs [target of cargo]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cargo, licenses, version } from './licenses.mjs';

const here = import.meta.dirname;
const target = process.argv.slice(2, 3);
const made = join(cargo.target_directory, ...target, 'release/bundle/nsis');
const dist = join(here, 'dist');
for (const folder of [made, dist]) rmSync(folder, { recursive: true, force: true });

writeFileSync(join(here, 'app/installer/LICENSES.txt'), licenses());
// Only here, because every other build would ask for that file too.
const config = { bundle: { resources: { 'installer/LICENSES.txt': 'LICENSES.txt' } } };
execFileSync(
  process.execPath,
  [
    ...[join(here, 'node_modules/@tauri-apps/cli/tauri.js'), 'bundle', '--ci'],
    ...['--config', JSON.stringify(config)],
    ...target.flatMap((one) => ['--target', one]),
  ],
  { cwd: here, stdio: 'inherit' },
);

const [file, ...more] = readdirSync(made);
assert.ok(file.endsWith('-setup.exe') && !more.length, [file, ...more].join(' '));
const name = `OpenClick-${version}-windows-x64-setup.exe`;
mkdirSync(dist);
cpSync(join(made, file), join(dist, name));
const digest = createHash('sha256')
  .update(readFileSync(join(dist, name)))
  .digest('hex');
writeFileSync(join(dist, 'SHA256SUMS'), `${digest}  ${name}\n`);
console.log(`${digest}  ${name}`);
