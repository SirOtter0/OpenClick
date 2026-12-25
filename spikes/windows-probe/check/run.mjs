// Measures the probe on a real Windows desktop:
// node run.mjs <probador.exe> <family> [base|first|again|more|long|asleep] [covered|minimized|tab|desktop|locked|dark|normal|normal-tab]
// Families: chrome, edge, firefox, electron-<version>, classic. Pages come from this computer only.
import { execSync, spawn } from 'node:child_process';
import {
  appendFileSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const [file, family, plan = 'base', scene = 'covered'] = process.argv.slice(2);
const probe = resolve(file);
const room = mkdtempSync(join(tmpdir(), 'probe-'));
const BOX = { x: 0, y: 0, w: 520, h: 560 };
const AT = { x: 260, y: 400 };
const NOTES = { x: 540, y: 540, w: 470, h: 170 };
const rows = [];
const broken = [];
const children = [];
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const expect = (fine, what) => {
  if (!fine) broken.push(what);
};

async function until(what, get, seconds = 40) {
  for (let i = 0; i < seconds * 5; i++) {
    const value = await get();
    if (value) return value;
    await wait(200);
  }
  throw new Error(`timed out: ${what}\n${(await desk({ do: 'all' })).join('\n')}`);
}

function start(program, args, options = {}) {
  const child = spawn(program, args.map(String), { stdio: 'ignore', ...options });
  child.ended = new Promise((done) => child.on('exit', done));
  children.push(child);
  return child;
}

// The helper that finds windows, moves the pointer and types like a person.
const helper = spawn(
  'powershell.exe',
  ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(here, 'desk.ps1')],
  { stdio: ['pipe', 'pipe', 'inherit'] },
);
const lines = createInterface({ input: helper.stdout })[Symbol.asyncIterator]();
const read = async () => {
  const { value, done } = await lines.next();
  if (done) throw new Error('the helper ended');
  return JSON.parse(value);
};
let turn = read();
function desk(order) {
  const mine = turn.then(async () => {
    helper.stdin.write(JSON.stringify(order) + '\n');
    const answer = await read();
    if (!answer.ok) throw new Error(`${order.do}: ${answer.error}`);
    return answer.value;
  });
  turn = mine.catch(() => {});
  return mine;
}

// Pages tell their counters to this server.
const pages = new Map();
const orders = new Map();
const beats = new Map();
const order = (name, what) => orders.get(name).write(`data: ${what}\n\n`);
const server = createServer((request, response) => {
  const [, name, path] = request.url.split('/');
  if (request.method === 'GET') {
    if (path === 'orders') {
      response.writeHead(200, { 'content-type': 'text/event-stream' });
      response.write(':\n\n');
      return orders.set(name, response);
    }
    response.setHeader('content-type', 'text/html');
    if (name === 'other') return response.end('<title>OpenClick other tab</title>');
    if (name === 'typing') return response.end(readFileSync(join(here, 'typing.html')));
    return response.end(/^(\?.*)?$/.test(path) ? readFileSync(join(here, 'cookie.html')) : '');
  }
  let body = '';
  request.on('data', (chunk) => (body += chunk));
  request.on('end', () => {
    if (path === 'freeze' || path === 'resume') console.log(`${name}: ${path}`);
    beats.set(name, Date.now());
    const next = JSON.parse(body);
    if (!(pages.get(name)?.clicks > next.clicks)) pages.set(name, next);
    response.end();
  });
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));
const address = (name) =>
  `http://127.0.0.1:${server.address().port}/${name}/${plan === 'long' ? '?heavy' : ''}`;
const openTab = new Map();

const first = (...paths) => paths.find(existsSync) ?? paths[0];
const chromium = (name, program) => () => {
  const profile = join(room, `${name}-profile`);
  start(program, [
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    `--window-position=${BOX.x},${BOX.y}`,
    `--window-size=${BOX.w},${BOX.h}`,
    '--new-window',
    address(name),
  ]);
  openTab.set(name, (page, window) =>
    start(program, [
      `--user-data-dir=${profile}`,
      ...(window ? ['--new-window'] : []),
      address(page),
    ]),
  );
};
const electron = (name, version) => () => {
  const folder = join(room, `${name}-app`);
  mkdirSync(folder);
  writeFileSync(join(folder, 'package.json'), '{ "name": "check", "main": "main.js" }');
  writeFileSync(
    join(folder, 'main.js'),
    `const { app, BrowserWindow } = require('electron');
    app.setPath('userData', ${JSON.stringify(join(room, `${name}-profile`))});
    app.whenReady().then(() => {
      console.log('electron ' + process.versions.electron);
      new BrowserWindow({ x: 0, y: 0, width: 520, height: 560 }).loadURL(process.env.CHECK_URL);
    });`,
  );
  const quiet = { cwd: folder, stdio: 'inherit' };
  execSync(`npm install --no-audit --no-fund --ignore-scripts electron@${version}`, quiet);
  execSync('node node_modules/electron/install.js', quiet);
  start(join(folder, 'node_modules/electron/dist/electron.exe'), [folder], {
    env: { ...process.env, CHECK_URL: address(name) },
    stdio: 'inherit',
  });
};
const firefox = () => {
  const profile = join(room, 'firefox-profile');
  mkdirSync(profile);
  const settings = {
    'browser.aboutwelcome.enabled': false,
    'browser.shell.checkDefaultBrowser': false,
    'browser.startup.homepage_override.mstone': 'ignore',
    'datareporting.policy.dataSubmissionEnabled': false,
    'termsofuse.bypassNotification': true,
  };
  writeFileSync(
    join(profile, 'user.js'),
    Object.entries(settings)
      .map(([key, value]) => `user_pref(${JSON.stringify(key)}, ${JSON.stringify(value)});\n`)
      .join(''),
  );
  const program = first(
    'C:/Program Files/Mozilla Firefox/firefox.exe',
    'C:/Program Files (x86)/Mozilla Firefox/firefox.exe',
  );
  start(program, ['-profile', profile, '-new-window', address('firefox')]);
  openTab.set('firefox', (page, window) =>
    start(program, ['-profile', profile, window ? '-new-window' : '-new-tab', address(page)]),
  );
};
const windows = (name, kind, box) => () =>
  start('powershell.exe', [
    ...['-NoProfile', '-STA', '-ExecutionPolicy', 'Bypass', '-File', join(here, 'window.ps1')],
    ...['-Kind', kind, '-Title', `OpenClick check ${name}`, '-Out', join(room, name)],
    ...['-X', box.x, '-Y', box.y, '-W', box.w, '-H', box.h],
  ]);

const families = {
  chrome: {
    chrome: chromium(
      'chrome',
      first(
        'C:/Program Files/Google/Chrome/Application/chrome.exe',
        'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
      ),
    ),
  },
  edge: {
    edge: chromium(
      'edge',
      first(
        'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
        'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
      ),
    ),
  },
  firefox: { firefox },
  classic: { winforms: windows('winforms', 'winforms', BOX), wpf: windows('wpf', 'wpf', BOX) },
};

if (family.startsWith('electron-'))
  families[family] = { [family]: electron(family, family.slice('electron-'.length)) };

const saved = (name) =>
  existsSync(join(room, name)) ? readFileSync(join(room, name), 'utf8') : null;
const counter = (name) => () => {
  const page = pages.get(name);
  if (page) return page;
  const clicks = Number(saved(name) ?? NaN);
  return Number.isNaN(clicks) ? null : { clicks, accepted: clicks };
};

async function open(name, launch) {
  launch();
  const count = counter(name);
  const title = pages.has(name) || family !== 'classic' ? 'OpenClick check page' : `check ${name}`;
  const window = await until(`window of ${name}`, () => desk({ do: 'find', title }));
  await until(`first count of ${name}`, count);
  await wait(1500);
  await desk({ do: 'place', window, ...BOX });
  return { name, window, count };
}

let serial = 0;
async function trial(
  target,
  { method, route, stage, button, count = 10, every, hold = 30, busy, note = '', during, ...so },
) {
  await desk({ do: 'place', window: target.window, ...BOX });
  // The user is somewhere else.
  await desk({ do: 'press', x: NOTES.x + 60, y: NOTES.y + 100 });
  await wait(300);
  const from = target.count();
  const written = saved('notes');
  const out = join(room, `${++serial}.json`);
  const child = start(
    probe,
    [
      ...['--cli', '--at', AT.x, AT.y, '--method', method, '--stage', stage],
      ...['--count', count, '--every', every, '--hold', hold, '--out', out],
      ...(route ? ['--route', route] : []),
      ...(button ? ['--button', button] : []),
      ...(so.listen ? ['--listen'] : []),
    ],
    { stdio: 'inherit' },
  );
  const text = busy ? 'mientras tanto escribo aqui sin parar' : '';
  if (busy) await desk({ do: 'work', x: NOTES.x, y: NOTES.y, text, ms: 2500 + count * every });
  if (during) await during(child);
  const code = await child.ended;
  let to;
  do {
    to = target.count();
    await wait(500);
  } while (target.count().clicks !== to.clicks);
  to = target.count();
  if (!existsSync(out)) throw new Error(`the probe ended with ${code} and no result`);
  const says = JSON.parse(readFileSync(out, 'utf8'));
  const front = (await desk({ do: 'front' }).catch(() => '')) ?? '';
  const added = (key) => (to[key] === undefined ? undefined : to[key] - from[key]);
  const row = {
    target: target.name,
    note,
    method,
    stage,
    every,
    sent: says.sent ?? 0,
    confirmed: says.confirmed,
    confirmedLast: says.confirmedLast,
    clicks: added('clicks'),
    accepted: added('accepted'),
    trusted: added('trusted'),
    withoutMouse: added('withoutMouse'),
    right: added('right'),
    middle: added('middle'),
    double: added('double'),
    hidden: added('hidden'),
    seen: to.visibility,
    state: `${says.before ?? ''} / ${says.after ?? ''}`,
    place: to.x === undefined || !added('clicks') ? '' : `${to.x},${to.y}`,
    raised: says.raised,
    error: says.error ?? '',
    code,
    milliseconds: says.milliseconds,
    again: says.again,
    againMs: says.againMs,
    cpu: says.cpu,
    asked: route ?? '',
    control: says.accessible,
    identity: says.identity,
    size: says.size,
    page: says.page,
    classes: says.classes,
    scaling: says.scaling,
  };
  rows.push(row);
  console.log(JSON.stringify(row));
  const what = `${target.name} ${note} ${method} ${stage} ${route ?? ''}`.trim();
  if (busy)
    expect(saved('notes') === written + text, `${what}: typed text changed: ${saved('notes')}`);
  else expect(so.moves || says.pointerMoved !== true, `${what}: the pointer moved`);
  // A new tab or the lock screen comes to the front by itself.
  if (!during) expect(front.includes('notes'), `${what}: "${front}" is in front`);
  expect(
    !(row.clicks > row.sent * (button === 'double' ? 2 : 1) + (so.extra ?? 0)),
    `${what}: more clicks than sent`,
  );
  return row;
}

// Control: without this one, a zero says nothing about the probe.
async function real(target) {
  await desk({ do: 'place', window: target.window, ...BOX });
  const from = target.count().clicks;
  await desk({ do: 'press', ...AT });
  await wait(500);
  const added = target.count().clicks - from;
  console.log(`real click on ${target.name}: ${added}`);
  expect(added === 1, `${target.name}: a real click counts ${added}`);
  if (added !== 1) await picture(`${target.name}-real`, { x: 0, y: 0, w: 1024, h: 768 });
}

function show(name, file) {
  const text = readFileSync(file).toString('base64');
  console.log(`::group::picture ${name}`);
  for (let i = 0; i < text.length; i += 4000) console.log(`PNG ${name} ${text.slice(i, i + 4000)}`);
  console.log('::endgroup::');
}
async function picture(name, area) {
  const file = join(room, `${name}.png`);
  await desk({ do: 'shot', ...area, file });
  show(name, file);
}

// The whole way that a person follows in the panel.
async function journey(target) {
  let trials = 0;
  await desk({ do: 'place', window: target.window, ...BOX });
  const child = start(probe, []);
  const panel = await until('panel', () => desk({ do: 'find', title: 'Probador de OpenClick' }));
  const [left, top, right, bottom] = await desk({ do: 'where', window: panel, id: 0 });
  await desk({ do: 'place', window: panel, x: 530, y: 0, w: right - left, h: bottom - top });
  const press = async (id) => {
    const area = await desk({ do: 'where', window: panel, id: 100 + id });
    await desk({ do: 'press', x: (area[0] + area[2]) >> 1, y: (area[1] + area[3]) >> 1 });
  };
  const active = (id) => desk({ do: 'enabled', window: panel, id: 100 + id });
  const screen = { x: 0, y: 0, w: 1024, h: 768 };
  await press(0);
  await desk({ do: 'move', ...AT });
  await until('choice', () => active(1), 15);
  console.log(await desk({ do: 'part', window: panel, id: 108 }));
  await press(1);
  let count = target.count().clicks;
  for (let step = 1; ; step++) {
    if (step === 2) {
      await wait(4500);
      await picture(`${target.name}-covered`, screen);
    }
    await until('question', async () => (await active(2)) || (await active(6)), 30);
    if (await active(6)) break;
    trials = step;
    await wait(400);
    const now = target.count().clicks;
    console.log(`journey ${target.name}: step ${step} counted ${now - count}`);
    // The second way has to work from the first question on, as it does for a person.
    if (step > 3) expect(now - count === 10, `journey: step ${step} counted ${now - count}`);
    if (step === 1) await picture(`${target.name}-question`, screen);
    await press(now - count === 10 ? 2 : now > count ? 3 : 4);
    count = now;
  }
  // Fewer means that the panel found no control on the first question.
  expect(trials === 7, `journey: only ${trials} trials`);
  await press(6);
  await wait(300);
  const report = await desk({ do: 'part', window: panel, id: 110 });
  const copied = await desk({ do: 'clipboard' });
  await picture(`${target.name}-end`, screen);
  console.log(report);
  expect(copied?.trim() === report.trim(), 'the copied text is different');
  await desk({ do: 'close', window: panel });
  const code = await Promise.race([child.ended, wait(5000)]);
  expect(code === 0, `the panel ended with ${code}`);
}

// A program that runs as administrator takes no clicks from one that does not. Here
// everything runs as administrator, so a copy of the probe runs with fewer rights instead.
async function weaker() {
  const folder = join(room, 'low');
  const out = join(folder, 'result.json');
  mkdirSync(folder);
  copyFileSync(probe, join(folder, 'probador.exe'));
  execSync(`icacls "${folder}" /setintegritylevel (OI)(CI)L /T`, { stdio: 'ignore' });
  const args = ['--cli', '--at', AT.x, AT.y, '--method', 'a', '--count', 3, '--every', 100];
  await start(join(folder, 'probador.exe'), [...args, '--out', out]).ended;
  const says = existsSync(out) ? readFileSync(out, 'utf8') : 'no result';
  console.log('weaker', says);
  expect(says.includes('como administrador'), 'fewer rights: no clear reason');
}

// What a longer session brings: high speed, a game that draws its button again, other tabs.
async function more(target) {
  const { name } = target;
  const b = { method: 'b', stage: 'covered' };
  for (const [every, count] of [
    [10, 300],
    [5, 600],
    [2, 1000],
    [0, 1000],
  ])
    await trial(target, { ...b, note: 'speed', every, count });
  await trial(target, {
    ...{ method: 'b', stage: 'visible', every: 250, count: 60, note: 'other desktop' },
    during: async () => {
      await wait(4000);
      await desk({ do: 'keys', keys: [0x5b, 0x11, 0x44] }); // Win+Ctrl+D opens another desktop.
      await wait(4000);
      const cloaked = await desk({ do: 'cloaked', window: target.window });
      console.log('other desktop: cloaked', cloaked, '· clicks so far', target.count().clicks);
    },
  });
  await desk({ do: 'keys', keys: [0x5b, 0x11, 0x73] }); // Win+Ctrl+F4 closes it.
  await wait(1500);
  if (!orders.has(name)) return;
  for (const button of ['right', 'middle', 'double'])
    await trial(target, { method: 'a', stage: 'visible', every: 250, note: button, button });
  for (const what of ['div', 'canvas']) {
    order(name, what);
    await wait(1000);
    for (const stage of ['visible', 'covered', 'minimized'])
      await trial(target, { method: 'b', stage, every: 250, note: what });
  }
  order(name, 'reload');
  await wait(2000);
  const change = (what) => async () => {
    await wait(5000);
    order(name, what);
  };
  for (const stage of ['covered', 'minimized'])
    // Without a name, the control has to be found by its place.
    for (const what of ['replace', 'reload', 'nameless', 'replace', 'reload'])
      await trial(target, {
        ...{ method: 'b', stage, every: 250, count: 40 },
        ...{ note: what, during: change(what) },
      });
  if (openTab.has(name))
    await trial(target, {
      ...{ method: 'b', stage: 'visible', every: 250, count: 40, note: 'other tab' },
      during: async () => {
        await wait(4000);
        openTab.get(name)('other');
      },
    });
}

// A page loads again while nobody sees it, and later its window is in sight again.
async function again(target) {
  const { name, window } = target;
  // Closer pairs than this are one long chain of clicks for a page.
  await trial(target, {
    ...{ method: 'a', stage: 'visible', every: 700, note: 'double', button: 'double' },
  });
  for (const stage of ['covered', 'minimized'])
    await trial(target, {
      ...{ method: 'b', stage, every: 250, count: 60, note: 'reload, shown' },
      during: async () => {
        await wait(5000);
        order(name, 'reload');
        await wait(2500);
        // Away from its cover.
        await desk({ do: 'place', window, ...BOX, x: stage === 'covered' ? 500 : BOX.x });
      },
    });
  const text = 'mientras tanto escribo aqui';
  const spaces = text.split(' ').length - 1;
  const typed = () => pages.get('typing')?.text ?? '';
  // The person writes in the same program: in the page itself, another tab, another window.
  for (const where of ['page', ...(openTab.has(name) ? ['window', 'tab'] : [])]) {
    pages.delete('typing');
    let other;
    await trial(target, {
      ...{ method: 'b', stage: 'visible', every: 100, count: 250, note: `typing, ${where}` },
      moves: true,
      // In the page itself the button takes the keyboard, and every space presses it.
      extra: where === 'page' ? spaces : 0,
      during: async () => {
        await wait(2000);
        let at = { x: BOX.x + 260, y: BOX.y + BOX.h - 40 };
        if (where === 'page') order(name, 'field');
        else {
          openTab.get(name)('typing', where === 'window');
          other = await until(where, () => desk({ do: 'find', title: 'OpenClick typing page' }));
          await wait(1500);
          const [left, top, right, bottom] = await desk({ do: 'where', window: other, id: 0 });
          at = { x: (left + right) >> 1, y: (top + bottom) >> 1 };
        }
        await wait(500);
        await desk({ do: 'press', ...at });
        await desk({ do: 'work', x: at.x - 100, y: at.y - 100, text, ms: 5000 });
        if (where === 'window') await picture(`${name}-typing`, { x: 0, y: 0, w: 1024, h: 768 });
      },
    });
    console.log(`typing in the same program, ${where}: "${typed()}"`);
    if (where !== 'page') expect(typed() === text, `${name} typing, ${where}: "${typed()}"`);
    if (where === 'window') await desk({ do: 'close', window: other });
    await wait(1000);
  }
}

// Edge puts tabs to sleep that nobody looks at. Its own policy makes it do so after 30 seconds.
// The scenes "normal" and "normal-tab" keep the settings that everybody has and last longer.
const normal = scene.startsWith('normal');
if (plan === 'asleep' && !normal)
  for (const [key, value] of [
    ['SleepingTabsEnabled', 1],
    ['SleepingTabsTimeout', 30],
  ])
    execSync(
      `reg add HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge /v ${key} /t REG_DWORD /d ${value} /f`,
    );
async function asleep(target) {
  const { name, window } = target;
  const tab = scene.endsWith('tab');
  order(name, 'life');
  await trial(target, {
    ...{ method: 'b', every: 250, count: normal ? 4800 : 1200 },
    ...{ note: `asleep, ${scene}`, moves: true, listen: true },
    stage:
      tab || scene === 'desktop'
        ? 'visible'
        : ({ locked: 'covered', dark: 'visible', normal: 'minimized' }[scene] ?? scene),
    during: async (child) => {
      await wait(4000);
      if (tab) openTab.get(name)('other');
      if (scene === 'desktop') await desk({ do: 'keys', keys: [0x5b, 0x11, 0x44] }); // Win+Ctrl+D
      if (scene === 'locked') execSync('rundll32.exe user32.dll,LockWorkStation');
      if (scene === 'dark') await desk({ do: 'dark' });
      let done = false;
      void child.ended.then(() => (done = true));
      let before = target.count().clicks;
      for (let half = 1; !done; half++) {
        for (let second = 0; second < 30 && !done; second++) await wait(1000);
        const now = target.count().clicks;
        const quiet = ((Date.now() - beats.get(name)) / 1000).toFixed(0);
        console.log(`half minute ${half}: ${now - before}, last sign ${quiet} s ago`);
        before = now;
      }
    },
  });
  if (scene === 'locked') return;
  // What arrives late, once somebody looks again.
  const before = target.count().clicks;
  if (tab)
    await desk({ do: 'keys', keys: [0x11, 0x31] }); // Ctrl+1 is the first tab.
  else if (scene === 'desktop')
    await desk({ do: 'keys', keys: [0x5b, 0x11, 0x73] }); // Win+Ctrl+F4
  else await desk({ do: 'place', window, ...BOX });
  await wait(4000);
  await picture(`${name}-asleep-${scene}`, { x: 0, y: 0, w: 1024, h: 768 });
  console.log(`load after looking again: ${target.count().clicks - before} more clicks`);
}

// What the program itself uses while nobody clicks.
async function load(target, what) {
  const known = { chrome: 'chrome', edge: 'msedge', firefox: 'firefox' };
  const order = { do: 'load', name: known[target.name] ?? 'electron' };
  const [from] = await desk(order);
  await wait(20000);
  const [to, memory] = await desk(order);
  const share = ((to - from) / 20) * 100;
  console.log(`load ${what}: ${share.toFixed(1)} % of one processor, ${memory.toFixed(0)} MB`);
}

// Twenty minutes in one go, at the usual speed.
async function long(target) {
  await load(target, 'before the first question');
  await trial(target, { method: 'b', stage: 'visible', every: 500, count: 4, note: 'first' });
  await load(target, 'after it');
  await trial(target, {
    ...{ method: 'b', stage: scene, every: 100, count: 12000, note: 'long' },
    during: async (child) => {
      let done = false;
      void child.ended.then(() => (done = true));
      let before = target.count().clicks;
      for (let minute = 1; !done; minute++) {
        for (let second = 0; second < 60 && !done; second++) await wait(1000);
        const now = target.count().clicks;
        console.log(`minute ${minute}: ${now - before}`);
        before = now;
      }
    },
  });
  await load(target, 'at the end');
}

let failure;
try {
  console.log('screen', await desk({ do: 'screen' }), 'cursor', await desk({ do: 'cursor' }));
  await desk({ do: 'clear' });
  windows('notes', 'notes', NOTES)();
  await until('notes', () => desk({ do: 'find', title: 'check notes' }));
  for (const [name, launch] of Object.entries(families[family])) {
    const target = await open(name, launch);
    console.log((await desk({ do: 'all' })).join('\n'));
    await real(target);
    if (plan !== 'base') {
      await { first: journey, again, more, long, asleep }[plan](target);
      continue;
    }
    for (const method of ['a', 'b']) {
      const every = method === 'a' ? 100 : 400;
      for (const stage of ['visible', 'partly', 'covered', 'minimized'])
        await trial(target, { method, stage, every, busy: stage === 'covered' });
    }
    for (const stage of ['visible', 'covered', 'minimized'])
      await trial(target, {
        ...{ method: 'b', stage, every: 100, count: 50, note: 'confirm', listen: true },
      });
    if (pages.has(name))
      for (const [method, every, count] of [
        ['a', 40, 75],
        ['a', 25, 120],
        ['b', 100, 30],
        ['b', 40, 75],
        ['b', 25, 120],
      ])
        await trial(target, { method, stage: 'covered', every, count, hold: 5 });
    // Every route alone: older browsers refuse the first one when nobody sees the window.
    for (const route of family.startsWith('electron-') ? ['invoke', 'default', 'direct'] : [])
      for (const stage of ['covered', 'minimized'])
        await trial(target, { method: 'b', route, stage, every: 200 });
    if (name !== 'wpf') await journey(target);
    if (name === 'winforms') {
      await weaker();
      execSync('powershell.exe -NoProfile -Command "(Get-AppxPackage).Name -join \' \'"', {
        stdio: 'inherit',
      });
    }
    await desk({ do: 'close', window: target.window });
    await wait(1000);
  }
} catch (error) {
  failure = error;
}
const columns = Object.keys(rows[0] ?? {});
const table = [
  columns,
  columns.map(() => '-'),
  ...rows.map((row) => columns.map((key) => row[key] ?? '')),
]
  .map((cells) => `| ${cells.join(' | ')} |`)
  .join('\n');
console.log(`TABLE\n${table}\nEND`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, table + '\n');
for (const what of broken) console.log('BROKEN ' + what);
if (failure) console.log('FAILED ' + failure.stack);
for (const child of children) child.kill();
helper.kill();
server.close();
process.exit(failure || broken.length ? 1 : 0);
