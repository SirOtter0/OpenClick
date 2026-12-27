// Puts the package for the Microsoft Store in store/dist, with a program that cargo has built. It
// has no signature: the store adds its own.
// node store/package.mjs <OpenClick.exe>
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { licenses, version } from '../licenses.mjs';
import { tool } from './kit.mjs';

const here = import.meta.dirname;
const program = resolve(process.argv[2]);
const dist = join(here, 'dist');
const box = join(dist, 'package');
rmSync(dist, { recursive: true, force: true });
mkdirSync(box, { recursive: true });

// The store refuses a version that begins with 0, and keeps the last part for itself.
const [major, minor, patch] = version.split('.').map(Number);
const identity = JSON.parse(readFileSync(join(here, 'identity.json'), 'utf8'));
const { bundle } = JSON.parse(readFileSync(join(here, '../app/tauri.conf.json'), 'utf8'));
const values = {
  ...identity,
  version: `${major + 1}.${minor}.${patch}.0`,
  description: bundle.shortDescription,
};
const manifest = readFileSync(join(here, 'AppxManifest.xml'), 'utf8').replace(
  /\{(\w+)\}/g,
  (_, key) => {
    assert.match(values[key], /^[^<>&"]+$/, key);
    return values[key];
  },
);
writeFileSync(join(box, 'AppxManifest.xml'), manifest);
cpSync(join(here, 'images'), join(box, 'images'), { recursive: true });

// The list that tells Windows which picture is for which size. Without this change to the
// settings, the bigger pictures would go to packages of their own.
const settings = join(dist, 'pictures.xml');
tool('makepri', 'createconfig', '/cf', settings, '/dq', 'en-US', '/pv', '10.0.0', '/o');
const usual = readFileSync(settings, 'utf8');
const single = usual.replace(/<packaging>[\s\S]*<\/packaging>/, '');
assert.notEqual(single, usual);
writeFileSync(settings, single);
const list = ['/mn', join(box, 'AppxManifest.xml'), '/of', join(box, 'resources.pri')];
tool('makepri', 'new', '/pr', box, '/cf', settings, ...list, '/o');

cpSync(program, join(box, 'OpenClick.exe'));
writeFileSync(join(box, 'LICENSES.txt'), licenses());
const file = join(dist, `OpenClick-${version}-store-x64.msix`);
tool('makeappx', 'pack', '/d', box, '/p', file, '/o');
rmSync(box, { recursive: true });
rmSync(settings);
console.log(`${file}\n${values.name} ${values.version} ${values.publisher}`);
if (/^CN=[0-]+$/.test(values.publisher))
  console.log('The store refuses it until identity.json has the values of Partner Center.');
