// What the Windows App Certification Kit of Microsoft says about the package for the store.
// node certify.mjs <package.msix>
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { appcert } from '../store/kit.mjs';
import { signed } from './package.mjs';
import { finish, shell } from './stage.mjs';

const report = join(mkdtempSync(join(tmpdir(), 'openclick-report-')), 'report.xml');
const run = (...args) => spawnSync(appcert, args, { stdio: 'inherit' }).status;
run('reset');
const what = ['-appxpackagepath', signed(resolve(process.argv[2])), '-reportoutputpath', report];
console.log(`the kit ends with ${run('test', ...what)}`);
const { overall, tests } = JSON.parse(
  shell(`$all = [xml](Get-Content -Raw '${report}')
    ConvertTo-Json -Compress -Depth 5 @{
      overall = $all.REPORT.OVERALL_RESULT
      tests = @($all.SelectNodes('//TEST') | ForEach-Object {
        @{ name = $_.NAME; optional = $_.OPTIONAL; result = $_.SelectSingleNode('RESULT').InnerText.Trim()
           texts = @($_.SelectNodes('MESSAGES/MESSAGE') | ForEach-Object { $_.TEXT }) } })
    }`),
);
for (const { name, optional, result, texts } of tests) {
  console.log(`${result.padEnd(8)} ${name}${optional === 'TRUE' ? ' (optional)' : ''}`);
  for (const text of texts) console.log(`         ${text}`);
}
console.log(overall);
finish(overall === 'PASS' ? 0 : 1);
