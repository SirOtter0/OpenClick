import { spawnSync } from 'node:child_process';
const [, , selection = 'integration', target = 'both', ...args] = process.argv;
const tests =
  selection === 'integration'
    ? ['check', 'e2e', 'profiles', 'editors', 'surfaces', 'lifecycle']
    : selection.split(',');
if (
  !tests.every((t) =>
    [
      'check',
      'e2e',
      'profiles',
      'benchmark',
      'editors',
      'surfaces',
      'screens',
      'lifecycle',
      'across-tabs',
      'upgrade',
      'across-ui',
      'audit',
    ].includes(t),
  ) ||
  !['both', 'chrome', 'firefox'].includes(target)
)
  throw new Error('Invalid suite');
for (const test of tests)
  for (const family of target === 'both' ? ['chrome', 'firefox'] : [target]) {
    if (test === 'upgrade' && family !== 'firefox') throw new Error('Firefox upgrade only');
    if (['audit', 'across-ui'].includes(test) && family === 'firefox')
      throw new Error('Axe is a Chromium-only check');
    console.log('▶ ' + test + ' · ' + family);
    const result = spawnSync(
      process.execPath,
      ['tests/browser/' + test + '.mjs', family, ...args],
      {
        stdio: 'inherit',
      },
    );
    if (result.status !== 0) process.exitCode = 1;
  }
