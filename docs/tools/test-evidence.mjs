// Normalize the file-level V8 totals and Vitest cases without machine paths,
// transient timings, host identifiers, logs or assertion internals.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { relative } from 'node:path';

const record = process.argv[2] === '--record';
assert(
  record || process.argv[2] === undefined,
  'Usage: node docs/tools/test-evidence.mjs [--record]',
);
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const version = read('package.json').version;
assert(/^\d+\.\d+\.\d+$/.test(version));
const local = (file) => {
  const name = relative('.', file).replaceAll('\\', '/');
  assert(/^(src|entrypoints|tests)\//.test(name) && existsSync(name), name);
  return name;
};
function report(name, value) {
  const path = 'docs/evidence/' + version + '/' + name + '.json';
  if (record) writeFileSync(path, JSON.stringify(value, null, 2) + '\n');
  else assert.deepEqual(read(path), value, name + ' evidence differs from the current run');
}
const result = read('artifacts/vitest.json');
const files = result.testResults
  .map((r) => ({
    file: local(r.name),
    cases: r.assertionResults.map((test) => ({ name: test.fullName.trim(), result: test.status })),
  }))
  .sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
const tests = files.reduce((total, file) => total + file.cases.length, 0);
assert(
  tests > 0 && result.success && tests === result.numTotalTests && tests === result.numPassedTests,
);
assert(files.every((f) => f.cases.every((c) => c.result === 'passed')));
const unit = {
  tests,
  passed: result.numPassedTests,
  failed: result.numFailedTests,
  pending: result.numPendingTests,
  files,
};
const coverage = Object.fromEntries(
  Object.entries(read('coverage/coverage-summary.json')).map(([file, totals]) => [
    file === 'total' ? file : local(file),
    Object.fromEntries(['lines', 'statements', 'functions', 'branches'].map((k) => [k, totals[k]])),
  ]),
);
for (const metric of ['lines', 'statements', 'functions', 'branches']) {
  for (const key of ['total', 'covered']) {
    assert.equal(
      coverage.total[metric][key],
      Object.entries(coverage)
        .filter(([file]) => file !== 'total')
        .reduce((n, [, t]) => n + t[metric][key], 0),
    );
  }
}
report('vitest', unit);
report('coverage', coverage);
console.log(
  record ? 'Recorded' : 'Matched',
  tests,
  'passing cases and V8 totals in',
  Object.keys(coverage).length - 1,
  'source files.',
);
