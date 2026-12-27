// The desktop of the checks: somebody who works at the computer, the hand of OpenClick,
// the programs that get the clicks, and a server for the pages.
import { execFileSync, execSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as listen } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

const here = import.meta.dirname;
const room = mkdtempSync(join(tmpdir(), 'openclick-'));
const children = [];

export const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export async function until(what, get, seconds = 15) {
  const end = Date.now() + seconds * 1000;
  for (;;) {
    const value = await get();
    if (value) return value;
    if (Date.now() > end) throw new Error(`timed out: ${what}`);
    await wait(50);
  }
}

function start(program, args, options = {}) {
  const child = spawn(program, args.map(String), { stdio: 'ignore', ...options });
  children.push(child);
  return child;
}

/** Somebody who takes one JSON order in each line and gives one answer. */
function talk(orders, answers) {
  const lines = createInterface({ input: answers })[Symbol.asyncIterator]();
  let last = Promise.resolve();
  const ask = (what, order = {}) => {
    const answer = last.then(async () => {
      orders.write(`${JSON.stringify({ do: what, ...order })}\n`);
      const { value, done } = await lines.next();
      if (done) throw new Error(`the helper ended at ${what}`);
      return JSON.parse(value);
    });
    last = answer.catch(() => {});
    return answer;
  };
  return ask;
}

const tools = resolve(process.env.CHECK_TOOLS ?? 'target/release/examples');
function helper(name) {
  const child = start(join(tools, name), [], { stdio: ['pipe', 'pipe', 'inherit'] });
  return Object.assign(talk(child.stdin, child.stdout), { process: child.pid });
}
export const person = helper('person.exe');
export const hand = helper('hand.exe');
/** Stops a whole program for a while. The person can go on meanwhile. */
export const hold = (process, ms) => helper('person.exe')('suspend', { process, ms });
/** Another hand. Windows trusts it less than all the other programs here, as at home. */
export async function weakHand() {
  let caller;
  const door = listen((one) => (caller = one)).listen(0, '127.0.0.1');
  await once(door, 'listening');
  const parts = [process.execPath, join(here, 'lower.mjs'), door.address().port];
  const line = [...parts, join(tools, 'hand.exe')].map((part) => `"${part}"`).join(' ');
  const started = await person('lower', { line });
  if (started.error) throw new Error(started.error);
  const socket = await until('the other hand', () => caller, 20);
  door.close();
  return Object.assign(talk(socket, socket), { leave: () => socket.destroy() });
}

// Pages tell their counters to this server, and do what it orders.
const counts = new Map();
const listeners = new Map();
const server = createServer((request, response) => {
  const [, name, what] = new URL(request.url, 'http://localhost').pathname.split('/');
  if (request.method === 'POST') {
    let body = '';
    request.on('data', (part) => (body += part));
    request.on('end', () => {
      const next = JSON.parse(body);
      // Two answers can overtake each other.
      const all = (count) => count.clicks + count.right + count.middle + count.double;
      if (!counts.has(name) || all(next) >= all(counts.get(name))) counts.set(name, next);
      response.end();
    });
  } else if (what === 'orders') {
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    response.write(':\n\n');
    listeners.set(name, response);
  } else if (what === '') {
    const page = readFileSync(join(here, 'game.html'), 'utf8');
    response.setHeader('content-type', 'text/html');
    response.end(page.replace('OpenClick check', `OpenClick check ${name}`));
  } else {
    response.writeHead(404).end();
  }
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const address = (name) => `http://127.0.0.1:${server.address().port}/${name}/`;

export const page = (name) => ({
  count: () => counts.get(name) ?? { clicks: 0, right: 0, middle: 0, double: 0 },
  order: (what) => listeners.get(name).write(`data: ${what}\n\n`),
});

const first = (...paths) => paths.find(existsSync) ?? paths[0];

function chromium(name, ...paths) {
  const program = first(...paths);
  const profile = `--user-data-dir=${join(room, name)}`;
  start(program, [profile, '--no-first-run', '--no-default-browser-check', address(name)]);
  return (other, how = []) =>
    start(program, [profile, ...how.map((word) => `--${word}`), address(other)]);
}

function firefox(name) {
  const profile = join(room, name);
  mkdirSync(profile);
  const settings = {
    'browser.aboutwelcome.enabled': false,
    // Windows would ask for a place in the taskbar, right above the icon of OpenClick.
    'browser.bypassAutoTriggerActions': true,
    'browser.shell.checkDefaultBrowser': false,
    'browser.startup.homepage_override.mstone': 'ignore',
    'datareporting.policy.dataSubmissionEnabled': false,
    'termsofuse.bypassNotification': true,
  };
  const lines = Object.entries(settings).map(
    ([key, value]) => `user_pref(${JSON.stringify(key)}, ${JSON.stringify(value)});\n`,
  );
  writeFileSync(join(profile, 'user.js'), lines.join(''));
  const program = first(
    'C:/Program Files/Mozilla Firefox/firefox.exe',
    'C:/Program Files (x86)/Mozilla Firefox/firefox.exe',
  );
  start(program, ['-profile', profile, '-new-window', address(name)]);
  return (other, how = ['new-tab']) =>
    start(program, ['-profile', profile, ...how.map((word) => `-${word}`), address(other)]);
}

function electron(name, version) {
  const folder = join(room, name);
  mkdirSync(folder);
  writeFileSync(join(folder, 'package.json'), '{ "name": "check", "main": "main.js" }');
  writeFileSync(
    join(folder, 'main.js'),
    `const { app, BrowserWindow } = require('electron');
    const address = process.argv.at(-1);
    const folder = require('node:path').join(__dirname, new URL(address).pathname);
    app.setPath('userData', folder);
    app.whenReady().then(() => new BrowserWindow().loadURL(address));`,
  );
  const options = { cwd: folder, stdio: 'inherit' };
  execSync(`npm install --no-audit --no-fund --ignore-scripts electron@${version}`, options);
  execSync('node node_modules/electron/install.js', options);
  const { version: exact } = JSON.parse(
    readFileSync(join(folder, 'node_modules/electron/package.json'), 'utf8'),
  );
  console.log(`Electron ${exact}`);
  const show = (other) =>
    start(join(folder, 'node_modules/electron/dist/electron.exe'), [folder, address(other)]);
  show(name);
  return show;
}

const saved = (name) => join(room, name);
function plain(kind, title) {
  const script = ['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File'];
  const args = ['-Kind', kind, '-Title', title, '-Out', saved(kind)];
  start('powershell.exe', [...script, join(here, 'plain.ps1'), ...args]);
}

// The PowerShell of Windows. A newer one that started this program would lend it its own modules,
// which do not work there.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => name.toLowerCase() !== 'psmodulepath'),
);
export const shell = (script) =>
  execFileSync('powershell.exe', ['-NoProfile', '-Command', script], { encoding: 'utf8', env });

/** What Windows tells about this place, from the inside out. For a scene that breaks. */
export const chain = ({ x, y }) =>
  shell(`Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, WindowsBase
    $one = [Windows.Automation.AutomationElement]::FromPoint((New-Object Windows.Point ${x}, ${y}))
    while ($one) {
      $all = $one.Current
      '{0} "{1}" {2} [{3}] offscreen {4}, enabled {5}, window {6}' -f $all.ControlType.ProgrammaticName, $all.AutomationId, $all.ClassName, $all.BoundingRectangle, $all.IsOffscreen, $all.IsEnabled, $all.NativeWindowHandle
      $one = [Windows.Automation.TreeWalker]::RawViewWalker.GetParent($one)
    }`);

/** A part of the screen in the log, for somebody who wants to see it. */
export function picture(name, { x, y, w, h }) {
  if (process.env.CHECK_PICTURES !== 'true') return;
  const file = join(room, `${name}.png`);
  shell(`Add-Type -AssemblyName System.Drawing
    $picture = New-Object Drawing.Bitmap ${w}, ${h}
    [Drawing.Graphics]::FromImage($picture).CopyFromScreen(${x}, ${y}, 0, 0, $picture.Size)
    $picture.Save('${file}')`);
  const parts = readFileSync(file)
    .toString('base64')
    .match(/.{1,4000}/g);
  for (const [at, part] of parts.entries()) console.log(`PICTURE ${name} ${at} ${part}`);
}

export const windows = () => person('windows');
const find = (title) =>
  until(
    `the window ${title}`,
    async () => (await windows()).find((one) => one.title.startsWith(title)),
    // The first start of a browser on a new machine can take twenty seconds.
    45,
  );

/** Waits until this page is open and counts. */
async function opened(name) {
  const { window, process } = await find(`OpenClick check ${name}`);
  await until('the first count', () => counts.has(name) && listeners.has(name));
  return { name, window, process, ...page(name) };
}

/** Starts the program of this family and waits until it counts. */
export async function open(family, name = family) {
  let tab;
  if (family === 'chrome') {
    const folder = 'Google/Chrome/Application/chrome.exe';
    tab = chromium(name, `C:/Program Files/${folder}`, `C:/Program Files (x86)/${folder}`);
  } else if (family === 'edge') {
    const folder = 'Microsoft/Edge/Application/msedge.exe';
    tab = chromium(name, `C:/Program Files (x86)/${folder}`, `C:/Program Files/${folder}`);
  } else if (family === 'firefox') {
    tab = firefox(name);
  } else if (family.startsWith('electron-')) {
    tab = electron(name, family.slice('electron-'.length));
  } else {
    plain(name, `OpenClick check ${name}`);
    const { window, process } = await find(`OpenClick check ${name}`);
    const file = saved(`${name}.json`);
    await until('the first count', () => existsSync(file));
    let last = null;
    const count = () => {
      try {
        last = JSON.parse(readFileSync(file, 'utf8'));
      } catch {
        // It is being written.
      }
      return last;
    };
    return { name, window, process, count };
  }
  /** The same page once more in a window of its own. */
  const more = (other) => {
    tab(other, ['new-window']);
    return opened(other);
  };
  return { ...(await opened(name)), tab, more };
}

/** Starts OpenClick, and tells when that process is over. A package has only its entry in the Start
 *  menu, which tells nothing. With a second start, the first one is left. */
export function launch(program) {
  if (program.startsWith('shell:')) {
    shell(`Start-Process '${program}'`);
    return until('one OpenClick', () => processes('OpenClick').length === 1).then(() => 0);
  }
  const child = start(program, []);
  return new Promise((done) => child.on('exit', done));
}

/** The programs with this name, and what they need. */
export const processes = (name) =>
  JSON.parse(
    shell(`ConvertTo-Json -Compress @(Get-Process -Name ${name} -ErrorAction SilentlyContinue |
      ForEach-Object { @{ id = $_.Id; seconds = $_.CPU; megabytes = $_.PrivateMemorySize64 / 1MB } })`).trim() ||
      '[]',
  );

/** The window in which the person writes, and one that can cover others. */
export async function openDesk() {
  plain('desk', 'OpenClick');
  const notes = await find('OpenClick notes');
  const cover = await find('OpenClick cover');
  const text = () => readFileSync(saved('desk.txt'), 'utf8');
  return { notes: notes.window, cover: cover.window, text };
}

export function finish(code) {
  for (const child of children) child.kill();
  // Browsers keep files open for a while, and the machine is thrown away.
  process.exit(code);
}
