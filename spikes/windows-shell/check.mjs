// Throwaway. node check.mjs panel <shell.exe> <signs.exe> | signs <signs.exe> <browser> | scale <signs.exe>
import { execFileSync, execSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const probe = fileURLToPath(new URL('../windows-probe/check/', import.meta.url));
const [part, ...rest] = process.argv.slice(2);
const room = mkdtempSync(join(tmpdir(), 'shell-'));
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const children = [];
function start(program, args = [], options = {}) {
  const child = spawn(program, args.map(String), { stdio: 'ignore', ...options });
  child.ended = new Promise((done) => child.on('exit', done));
  children.push(child);
  return child;
}
const helper = spawn(
  'powershell.exe',
  ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(probe, 'desk.ps1')],
  { stdio: ['pipe', 'pipe', 'inherit'] },
);
const lines = createInterface({ input: helper.stdout })[Symbol.asyncIterator]();
await lines.next();
async function desk(order) {
  helper.stdin.write(JSON.stringify(order) + '\n');
  const answer = JSON.parse((await lines.next()).value);
  if (!answer.ok) throw new Error(`${order.do}: ${answer.error}`);
  return answer.value;
}
async function until(what, get, seconds = 30) {
  for (let i = 0; i < seconds * 10; i++) {
    const value = await get();
    if (value) return value;
    await wait(100);
  }
  console.log((await desk({ do: 'all' })).join('\n'));
  throw new Error('timed out: ' + what);
}
const processes = (name) =>
  JSON.parse(
    execFileSync('powershell.exe', [
      '-NoProfile',
      '-Command',
      `ConvertTo-Json -Compress @(Get-Process -Name ${name} -ErrorAction SilentlyContinue | ForEach-Object { @{ id = $_.Id; cpu = $_.CPU; private = [int]($_.PrivateMemorySize64 / 1MB); set = [int]($_.WorkingSet64 / 1MB) } })`,
    ]).toString() || '[]',
  );
const sum = (all, key) => all.reduce((total, one) => total + one[key], 0);

async function panel(shell, signs) {
  const { chromium } = await import('playwright');
  const log = join(room, 'log.txt');
  const noted = (text) => existsSync(log) && readFileSync(log, 'utf8').includes(text);
  const env = {
    ...process.env,
    SHELL_LOG: log,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333',
  };
  await desk({ do: 'clear' });
  start(resolve(shell), [], { env });
  for (let round = 1; round <= 3; round++) {
    const window = await until('panel', () => desk({ do: 'find', title: 'OpenClick shell check' }));
    await until('page', () => noted('page '));
    await wait(1500);
    const open = processes('msedgewebview2');
    console.log(
      `round ${round}: ${open.length} browser processes, ${sum(open, 'private')} MB private, ${sum(open, 'set')} MB set, program`,
      processes('shell'),
    );
    if (round === 1) {
      const lines = execSync(
        `powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process -Filter \\"Name='msedgewebview2.exe'\\" | ForEach-Object CommandLine"`,
      ).toString();
      console.log(lines.split('\n')[0].slice(0, 1500));
    }
    try {
      const answer = await globalThis.fetch('http://127.0.0.1:9333/json/version');
      console.log('debugging port', answer.status, (await answer.text()).slice(0, 300));
      const browser = await chromium.connectOverCDP('http://127.0.0.1:9333', { timeout: 8000 });
      const page = browser.contexts()[0]?.pages()[0];
      console.log('driven:', page.url(), await page.textContent('#answer'));
      await browser.close();
    } catch (error) {
      console.log('debugging port', String(error.cause ?? error).slice(0, 400));
    }
    console.log(readFileSync(log, 'utf8'));
    writeFileSync(log, '');
    await desk({ do: 'close', window });
    const from = Date.now();
    await until('no browser process', () => processes('msedgewebview2').length === 0, 20).then(
      () => console.log(`closed: no browser process after ${Date.now() - from} ms`),
      () => console.log('closed: STILL THERE', processes('msedgewebview2')),
    );
    const [one] = processes('shell');
    await wait(5000);
    const [two] = processes('shell');
    console.log('closed: program', two, `processor in 5 s: ${(two.cpu - one.cpu).toFixed(3)} s`);
    await desk({ do: 'keys', keys: [0x11, 0x10, 0x77] }); // Ctrl+Shift+F8
    await wait(500);
    const second = start(resolve(shell), [], { env });
    console.log('second start ended with', await Promise.race([second.ended, wait(5000)]));
  }
  console.log(readFileSync(log, 'utf8'));
  execSync('taskkill /F /IM shell.exe');
  await wait(1000);
  start(resolve(signs), ['hotkey'], { stdio: 'inherit' });
  await wait(1000);
  writeFileSync(log, '');
  start(resolve(shell), [], { env });
  await wait(4000);
  console.log('with the shortcut taken:', readFileSync(log, 'utf8'));
}

async function signs(program, name) {
  const started = Date.now();
  const at = () => String(Date.now() - started).padStart(6);
  const server = createServer((request, response) => {
    if (request.method === 'GET') {
      if (request.url.endsWith('/orders'))
        return response.writeHead(200, { 'content-type': 'text/event-stream' }).write(':\n\n');
      response.setHeader('content-type', 'text/html');
      return response.end(
        request.url.startsWith('/other')
          ? `<title>OpenClick other tab</title><body style="height:100vh"><script>
               let n = 0; onclick = () => fetch('/other/hit', { method: 'POST', body: JSON.stringify({ hits: ++n }) });</script>`
          : readFileSync(join(probe, 'cookie.html')),
      );
    }
    let body = '';
    request.on('data', (chunk) => (body += chunk));
    request.on('end', () => {
      console.log(`${at()} ${request.url} says ${body.slice(0, 160)}`);
      response.end();
    });
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const address = (page) => `http://127.0.0.1:${server.address().port}/${page}/`;
  const file = {
    chrome: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    edge: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    firefox: 'C:/Program Files/Mozilla Firefox/firefox.exe',
  }[name];
  const profile = join(room, 'profile');
  const own =
    name === 'firefox'
      ? ['-profile', profile]
      : [`--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check'];
  if (name === 'firefox') {
    mkdirSync(profile);
    writeFileSync(
      join(profile, 'user.js'),
      `user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("termsofuse.bypassNotification", true);
user_pref("datareporting.policy.dataSubmissionEnabled", false);`,
    );
  }
  await desk({ do: 'clear' });
  start(file, [...own, name === 'firefox' ? '-new-window' : '--new-window', address('cookie')]);
  const window = await until('browser', () => desk({ do: 'find', title: 'OpenClick check page' }));
  await wait(2500);
  const place = (x = 0) => desk({ do: 'place', window, x, y: 0, w: 520, h: 560 });
  await place();
  await wait(1000);
  await desk({ do: 'press', x: 260, y: 400 });
  const watcher = spawn(resolve(program), ['watch', '260', '400', '66']);
  createInterface({ input: watcher.stdout }).on('line', (line) => console.log(at(), line));
  await wait(6000);
  const cover = (style) => [
    'covered by ' + style,
    async () => {
      const file = fileURLToPath(new URL('cover.ps1', import.meta.url));
      start('powershell.exe', [
        ...['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', file],
        ...['-Style', style, '-W', 620],
      ]);
      const over = await until('cover', () => desk({ do: 'find', title: 'check cover' }));
      return () => desk({ do: 'close', window: over });
    },
  ];
  const minimize = () =>
    execFileSync('powershell.exe', [
      '-NoProfile',
      '-Command',
      `(Add-Type -PassThru -Name W -Namespace N -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr w, int c);')::ShowWindow([IntPtr]${window}, 6)`,
    ]);
  const scenes = [
    [
      'screen off',
      async () => {
        const dark = spawn(resolve(program), ['dark', '6']);
        createInterface({ input: dark.stdout }).on('line', (line) => console.log(at(), line));
        await new Promise((done) => dark.on('exit', done));
        return async () => {};
      },
    ],
    cover('Sizable'),
    [
      'minimized',
      async () => {
        minimize();
        return () => place();
      },
    ],
    [
      'other tab',
      async () => {
        start(file, [...own, ...(name === 'firefox' ? ['-new-tab'] : []), address('other')]);
        await wait(2500);
        await desk({ do: 'press', x: 260, y: 400 });
        await wait(4000);
        minimize();
        await wait(3000);
        await place();
        await wait(1500);
        await desk({ do: 'press', x: 260, y: 400 });
        return () => desk({ do: 'keys', keys: [0x11, 0x31] }); // Ctrl+1
      },
    ],
    [
      'other desktop',
      async () => {
        await desk({ do: 'keys', keys: [0x5b, 0x11, 0x44] });
        return () => desk({ do: 'keys', keys: [0x5b, 0x11, 0x73] });
      },
    ],
  ];
  for (const [what, set] of scenes) {
    console.log(`${at()} === ${what}`);
    const back = await set();
    console.log(`${at()} ... set`);
    await wait(4000);
    console.log(`${at()} === shown again`);
    await back();
    await wait(3000);
  }
  console.log(`${at()} === locked`);
  execSync('rundll32.exe user32.dll,LockWorkStation');
  await new Promise((done) => watcher.on('exit', done));
  server.close();
}

async function scale(program) {
  const run = (command) =>
    console.log(command, '\n', execSync(command, { shell: 'powershell.exe' }).toString().trim());
  const tell = async () => console.log('screen', await desk({ do: 'screen' }));
  await tell();
  for (const [w, h] of [
    [1920, 1080],
    [2560, 1440],
  ]) {
    try {
      run(`Set-DisplayResolution -Width ${w} -Height ${h} -Force`);
    } catch (error) {
      console.log('no', w, h, String(error.message).slice(0, 300));
    }
    await tell();
    for (const percent of [125, 150, 200, 100])
      console.log(execFileSync(resolve(program), ['scale', percent]).toString().trim());
  }
}

let failed;
try {
  await { panel, signs, scale }[part](...rest);
} catch (error) {
  failed = error;
  console.log('FAILED', error.stack);
}
for (const child of children) child.kill();
helper.kill();
if (existsSync(room)) console.log('done');
process.exit(failed ? 1 : 0);
