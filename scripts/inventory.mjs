import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

// Keep the inventory portable. The local package manager also outputs
// absolute paths, authors and homepages, which this report does not need.
const report = JSON.parse(readFileSync(0, 'utf8'));
const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
const lock = createHash('sha256').update(readFileSync('pnpm-lock.yaml')).digest('hex');
const packages = Object.entries(report).flatMap(([license, rows]) =>
  rows.flatMap(({ name, versions }) =>
    versions.map((version) => ({
      name,
      version,
      license,
      direct: manifest.devDependencies[name] === version,
    })),
  ),
);
packages.sort((a, b) => {
  const x = a.name + '@' + a.version,
    y = b.name + '@' + b.version;
  return x < y ? -1 : x > y ? 1 : 0;
});
for (const [name, version] of Object.entries(manifest.devDependencies))
  assert(
    packages.some((p) => p.name === name && p.version === version),
    name + ' missing from this installation',
  );
const inventory = {
  project: manifest.name,
  license: manifest.license,
  version: manifest.version,
  packageManager: manifest.packageManager,
  lockfileSha256: lock,
  platform: process.platform + '-' + process.arch,
  note: 'Installed build and test dependencies for this platform. Optional native packages vary. See THIRD_PARTY.md for files distributed to end users.',
  packages,
};
mkdirSync('dist', { recursive: true });
writeFileSync('dist/dependencies.json', JSON.stringify(inventory, null, 2) + '\n');
console.log(
  packages.length +
    ' installed versions, ' +
    packages.filter((p) => p.direct).length +
    ' direct dependencies.',
);
