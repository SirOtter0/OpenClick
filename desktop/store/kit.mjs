// The tools of the newest Windows SDK on this machine.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const kits = 'C:/Program Files (x86)/Windows Kits/10';
const newest = () =>
  readdirSync(join(kits, 'bin'))
    .filter((name) => /^10\.[\d.]+$/.test(name))
    .sort((one, other) => one.localeCompare(other, 'en', { numeric: true }))
    .at(-1);

export const appcert = join(kits, 'App Certification Kit/appcert.exe');
/** What they say is only of interest when they fail. */
export function tool(name, ...args) {
  try {
    execFileSync(join(kits, 'bin', newest(), 'x64', `${name}.exe`), args, { stdio: 'pipe' });
  } catch (error) {
    throw new Error(`${name}: ${error.stdout} ${error.stderr}`, { cause: error });
  }
}
