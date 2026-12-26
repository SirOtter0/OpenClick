// What a person does with the program on a real Windows desktop: choose, try, start, close the
// panel, work on, and stop in each of the ways.
// CHECK_TOOLS=<folder of the examples> node app.mjs <OpenClick.exe> <family>
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  finish,
  launch,
  open,
  openDesk,
  person,
  picture,
  processes,
  shell,
  until,
  wait,
  windows,
} from './stage.mjs';

const [, , file, family = 'chrome'] = process.argv;
const program = resolve(file);
const words = JSON.parse(readFileSync(join(import.meta.dirname, '../shared/words.json'), 'utf8'));
/** What the program says. The machines speak English. */
const say = (key) => words[key][0];
const title = { chrome: 'Google Chrome', edge: 'Microsoft Edge' }[family];
const folder = join(process.env.APPDATA, 'io.github.sirotter0.openclick');

const BOX = { x: 40, y: 40, w: 800, h: 700 };
const NOTES = { x: 900, y: 40, w: 800, h: 560 };
const AT = { x: 238, y: 330 };
const KEYS = { ctrl: 0x11, shift: 0x10, escape: 0x1b, down: 0x28, f8: 0x77 };

// Windows writes down who asks for a connection, from now on.
const CONNECTIONS = '{0CCE9226-69AE-11D9-BED3-505054503030}';
shell(`auditpol /set /subcategory:"${CONNECTIONS}" /success:enable /failure:enable`);
rmSync(folder, { recursive: true, force: true });
const desk = await openDesk();
const target = await open(family);
/** WebView2 processes of other programs. */
const others = new Set(processes('msedgewebview2').map(({ id }) => id));
const browsers = () => processes('msedgewebview2').filter(({ id }) => !others.has(id));
const running = () => processes('OpenClick');
let broken = 0;

async function scene(name, body) {
  const from = Date.now();
  try {
    await body();
    console.log(`ok      ${name} (${Date.now() - from} ms)`);
  } catch (error) {
    broken++;
    console.log(`BROKEN  ${name}: ${error.message.replaceAll('\n', ' ')}`);
    const window = await panel();
    if (window)
      for (const one of await look(window))
        if (one.id || one.name) console.log(JSON.stringify(one));
    console.log((await windows()).map((one) => JSON.stringify(one)).join('\n'));
    picture(`${family}-broken-${name.replaceAll(/\W+/g, '-')}`, { x: 0, y: 0, w: 1920, h: 1080 });
    await again().catch((error) => console.log(`        ${error.message}`));
  }
}

const panel = async () => (await windows()).find((one) => one.title === 'OpenClick')?.window;
const look = (window) => person('look', { window });
const middle = ([left, top, right, bottom]) => ({
  x: Math.round((left + right) / 2),
  y: Math.round((top + bottom) / 2),
});
/** One thing in the panel, or nothing. */
const thing = async (id) => {
  const window = await panel();
  return window && (await look(window)).find((one) => one.id === id);
};
const ready = (id) =>
  until(`"${id}" can be pressed`, async () => {
    const one = await thing(id);
    return one?.enabled && one.area[2] > one.area[0] && one;
  });
const press = async (id) => person('click', middle((await ready(id)).area));
/** The panel says this to everybody, also to a screen reader. */
const says = async (text, seconds) => {
  let last;
  const there = async () => (last = (await thing('voice'))?.words)?.includes(text);
  await until('', there, seconds).catch(() => {
    throw new Error(`"${text}" did not come: "${last}"`);
  });
};
const rest = () => person('click', { x: NOTES.x + 300, y: NOTES.y + 200 });
const keys = (...list) => person('keys', { keys: list });
const clicks = () => target.count().clicks;

/** The person points at the button of the game and clicks. */
async function choose() {
  await press('pick');
  await until('the panel hides', async () => !(await panel()));
  await person('move', AT);
  await until('the label', async () =>
    (await windows()).find((one) => one.title.startsWith(`${title} · Button`)),
  );
  await person('click', AT);
  await until('the panel comes back', panel);
}
/** The program as it is after a target was chosen, whatever happened before. */
async function again() {
  shell('Stop-Process -Name OpenClick -Force -ErrorAction SilentlyContinue');
  await until('OpenClick is gone', () => !running().length);
  launch(program);
  await choose();
}
async function close() {
  await person('close', { window: await until('the panel', panel) });
  await until('the panel is closed', async () => !(await panel()));
}
/** Nothing arrives any more. What is under way may still come. */
async function quiet() {
  await wait(250);
  const before = clicks();
  await wait(1000);
  assert.equal(clicks(), before, 'it goes on');
}
const counts = (more, seconds = 15) => {
  const before = clicks();
  return until(`${more} clicks`, () => clicks() >= before + more, seconds);
};

/** The icon next to the clock, also when Windows tucks it away. */
async function icon() {
  const bar = (await windows()).find((one) => one.class === 'Shell_TrayWnd').window;
  const own = async (window) => (await look(window)).find((one) => /^OpenClick\b/.test(one.name));
  const there = await own(bar);
  if (there) return there;
  const more = (await look(bar)).find((one) => /hidden icons/i.test(one.name));
  assert.ok(more, 'no icon: ' + JSON.stringify((await look(bar)).map(({ name }) => name)));
  await person('click', middle(more.area));
  return until('the icon among the hidden ones', async () => {
    const box = (await windows()).find((one) => /overflow/i.test(one.class));
    return box && own(box.window);
  });
}
async function menu() {
  await person('click', { ...middle((await icon()).area), right: true });
  const { window } = await until('the menu', async () =>
    (await windows()).find((one) => one.class === '#32768'),
  );
  const items = (await look(window)).filter((one) => one.kind === 50011);
  return Object.assign(items, {
    press: (key) =>
      person('click', middle(items.find(({ name }) => name.startsWith(say(key))).area)),
  });
}

await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
await person('place', { window: target.window, ...BOX });
await person('place', { window: desk.notes, ...NOTES });
await rest();

await scene('the first start', async () => {
  launch(program);
  const window = await until('the panel', panel);
  await ready('pick');
  assert.equal((await thing('primary')).enabled, false, 'Start without a target');
  assert.equal(await person('front'), window, 'the panel is not in front');
  assert.equal(running().length, 1);
  picture(`${family}-first`, { x: 700, y: 150, w: 520, h: 760 });
});
await scene('choosing is given up by opening OpenClick again', async () => {
  await press('pick');
  await until('the panel hides', async () => !(await panel()));
  assert.equal(await launch(program), 0);
  await until('the panel comes back', panel);
  assert.equal((await ready('pick')) && (await thing('primary')).enabled, false);
  assert.equal(running().length, 1);
});
await scene('choosing', async () => {
  const before = clicks();
  await choose();
  assert.match((await ready('target')).name, new RegExp(`${title} · Button`));
  await says(say(family === 'edge' ? 'advice.edge' : 'advice.free'));
  assert.equal(await person('front'), await panel(), 'the panel is not in front');
  assert.equal(clicks(), before, 'the program got the click');
});
await scene('trying', async () => {
  const before = clicks();
  await press('try');
  const pointer = await person('pointer');
  await says(say('try.sent'));
  await until('the click', () => clicks() === before + 1, 3);
  await wait(500);
  assert.equal(clicks(), before + 1);
  assert.deepEqual(await person('pointer'), pointer, 'the pointer moved');
  picture(`${family}-tried`, { x: 700, y: 150, w: 520, h: 760 });
});
await scene('two hundred clicks with the panel closed, while the person writes', async () => {
  await press('primary');
  await counts(5);
  await says('Running');
  const open = [...running(), ...browsers()];
  await close();
  await rest();
  await until('WebView2 is gone', () => !browsers().length, 5);
  const [before] = running();
  const from = Date.now();
  const text = 'thequickbrownfoxjumpsoverthelazydog';
  const work = person('work', { x: NOTES.x + 100, y: NOTES.y + 100, text, ms: 9000 });
  await counts(200, 30);
  assert.equal(await work, 0, 'somebody else moved the pointer');
  assert.equal(desk.text(), text);
  const [after] = running();
  const total = (list, key) => list.reduce((sum, one) => sum + one[key], 0);
  console.log(
    `        open: ${open.length} processes, ${total(open, 'megabytes').toFixed(0)} MB;`,
    `closed: ${after.megabytes.toFixed(1)} MB, ${(after.seconds - before.seconds).toFixed(2)} s`,
    `of the processor in ${((Date.now() - from) / 1000).toFixed(1)} s`,
  );
});
await scene('the icon says how it goes and stops it', async () => {
  const one = await icon();
  assert.match(one.name, /^OpenClick\s+Running\W+[\d,]+ clicks/);
  const items = await menu();
  picture(`${family}-menu`, { x: 1420, y: 680, w: 500, h: 400 });
  console.log(`        ${JSON.stringify(items.map(({ name, enabled }) => [name, enabled]))}`);
  await items.press('stop');
  await quiet();
  assert.equal(running().length, 1, 'the icon is gone');
});
await scene('opening it again shows the count', async () => {
  assert.equal(await launch(program), 0);
  await ready('primary');
  const { words: count } = await until('the count', () => thing('statistics'));
  console.log(`        ${JSON.stringify(count || (await thing('statistics')).name)}`);
  assert.equal(running().length, 1);
});
await scene('the shortcut stops it with the panel closed', async () => {
  await press('primary');
  await counts(5);
  await close();
  await rest();
  await counts(5);
  await keys(KEYS.ctrl, KEYS.shift, KEYS.f8);
  await quiet();
});
await scene('the panel stops it, opened from the icon', async () => {
  await person('click', middle((await icon()).area));
  await press('primary');
  await counts(5);
  await close();
  assert.equal(await launch(program), 0);
  await press('stop');
  await quiet();
});
await scene('pausing and going on from the icon', async () => {
  await press('primary');
  await counts(5);
  await close();
  await (await menu()).press('pause');
  await quiet();
  await (await menu()).press('resume');
  await counts(5);
  await (await menu()).press('open');
  await until('the panel', panel);
  await ready('stop');
});
await scene('Escape stops it', async () => {
  // The panel has just been opened, so the keyboard is already in it.
  await ready('stop');
  await keys(KEYS.escape);
  await quiet();
});
await scene('a run that ends by itself keeps the icon', async () => {
  await press('limit');
  await keys(KEYS.down);
  await keys(0x0d);
  await ready('limit-value');
  const before = clicks();
  await press('primary');
  await counts(3);
  await close();
  await until('a hundred clicks', () => clicks() === before + 100, 20);
  await quiet();
  assert.equal(running().length, 1);
  assert.equal(await launch(program), 0);
  await says(say('end.limit'));
});
await scene('closing without a run ends the program', async () => {
  await close();
  await until('OpenClick is gone', () => !running().length, 5);
  await until('WebView2 is gone', () => !browsers().length, 5);
});
await scene('the file says nothing about what the person has open', async () => {
  const saved = join(folder, 'openclick.json');
  assert.ok(existsSync(saved));
  const text = readFileSync(saved, 'utf8');
  const { program: name, window } = JSON.parse(text).profiles[0].targets[0].place;
  console.log(`        ${name} ${JSON.stringify(window)}`);
  for (const secret of ['OpenClick check', '127.0.0.1', 'Program Files', ':\\\\', 'cookie.'])
    assert.ok(!text.includes(secret), secret);
});
await scene('OpenClick asks for no connection', async () => {
  const found =
    shell(`$all = Get-WinEvent -FilterHashtable @{ LogName = 'Security'; Id = 5154, 5155, 5156, 5157, 5158, 5159 } -ErrorAction SilentlyContinue
    "all $($all.Count)"
    $all | ForEach-Object {
      $data = @{}
      foreach ($one in ([xml]$_.ToXml()).Event.EventData.Data) { $data[$one.Name] = $one.'#text' }
      "$($_.Id) $(Split-Path -Leaf $data.Application) $($data.DestAddress) $($data.DestPort)"
    } | Where-Object { $_ -match 'openclick|webview' } | Group-Object | ForEach-Object { "$($_.Count) x $($_.Name)" }`);
  console.log(`        ${found.trim().replaceAll('\r\n', '\n        ')}`);
  assert.match(found, /^all [1-9]/, 'Windows wrote nothing down');
  assert.doesNotMatch(found, /openclick\.exe/i);
});
console.log(broken ? `${broken} BROKEN` : 'every scene passed');
finish(broken ? 1 : 0);
