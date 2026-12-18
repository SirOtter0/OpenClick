import { spawnSync } from 'node:child_process';
const [, , test = 'e2e', target = 'both', ...args] = process.argv;
if (
  !['check', 'e2e', 'benchmark', 'screens', 'lifecycle', 'audit'].includes(test) ||
  !['both', 'chrome', 'firefox'].includes(target)
)
  throw new Error('Invalid suite');
for (const family of target === 'both' ? ['chrome', 'firefox'] : [target]) {
  console.log('▶ ' + test + ' · ' + family);
  const result = spawnSync(process.execPath, ['tests/browser/' + test + '.mjs', family, ...args], {
    stdio: 'inherit',
  });
  if (result.status !== 0) process.exitCode = 1;
}
