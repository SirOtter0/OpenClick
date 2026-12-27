// What a person sees and does in OpenClick. All checks of the whole program use it.
// node <check> <OpenClick.exe or package of the store> <family>
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { add } from './package.mjs';
import { finish, person, picture, processes, shell, until, wait, windows } from './stage.mjs';

const [, , file, chosen = 'chrome'] = process.argv;
const packed = file.endsWith('.msix') && add(resolve(file));
export const program = packed ? packed.start : resolve(file);
export const family = chosen;
export const ID = 'io.github.sirotter0.openclick';
const words = JSON.parse(readFileSync(join(import.meta.dirname, '../shared/words.json'), 'utf8'));
/** What the program says. The machines speak English. */
export const say = (key, values = {}) =>
  words[key][0].replace(/\{(\w+)\}/g, (_, name) => values[name]);
/** How OpenClick calls the program of this family. */
export const title =
  { chrome: 'Google Chrome', edge: 'Microsoft Edge', firefox: 'Firefox' }[family] ??
  (family.startsWith('electron') ? 'electron' : 'powershell');
export const folder = join(packed ? packed.roaming : process.env.APPDATA, ID);
rmSync(folder, { recursive: true, force: true });

export const BOX = { x: 40, y: 40, w: 800, h: 700 };
export const NOTES = { x: 900, y: 40, w: 800, h: 560 };
/** On the button of every program. */
export const AT = { x: 238, y: 330 };
export const KEYS = {
  ...{ ctrl: 0x11, shift: 0x10, enter: 0x0d, escape: 0x1b, tab: 0x09, windows: 0x5b },
  ...{ back: 0x08, end: 0x23 },
  ...{ right: 0x27, down: 0x28, f7: 0x76, f8: 0x77, f9: 0x78 },
};

export const running = () => processes('OpenClick');
export const panel = async () => (await windows()).find((one) => one.title === 'OpenClick')?.window;
export const look = (window) => person('look', { window });
export const middle = ([left, top, right, bottom]) => ({
  x: Math.round((left + right) / 2),
  y: Math.round((top + bottom) / 2),
});
/** One thing in the panel, or nothing. */
export const thing = async (id) => {
  const window = await panel();
  return window && (await look(window)).find((one) => one.id === id);
};
export const ready = (id) =>
  until(`"${id}" can be pressed`, async () => {
    const one = await thing(id);
    return one?.enabled && one.area[2] > one.area[0] && one;
  });
let pressed = 0;
/** The panel ignores the second half of a double click, and two of our clicks can be that near. */
export const press = async (id) => {
  await wait(Math.max(0, pressed + 600 - Date.now()));
  await person('click', middle((await ready(id)).area));
  pressed = Date.now();
};
/** The panel says this to everybody, also to a screen reader. */
export const says = async (text, seconds) => {
  let last;
  const there = async () => (last = (await thing('voice'))?.words)?.includes(text);
  await until('', there, seconds).catch(() => {
    throw new Error(`"${text}" did not come: "${last}"`);
  });
};
/** Something in the panel has this text. */
export const reads = (text, seconds) =>
  until(
    `"${text}"`,
    async () => {
      const window = await panel();
      return window && (await look(window)).some((one) => one.name.includes(text));
    },
    seconds,
  );
export const rest = () => person('click', { x: NOTES.x + 300, y: NOTES.y + 200 });
export const keys = (...list) => person('keys', { keys: list });

/** The person points at the button of the game and clicks. */
export async function choose() {
  // Once there is a target, its own words lead there.
  const way = await until('a way to choose', async () => {
    for (const id of ['pick', 'target']) if ((await thing(id))?.enabled) return id;
  });
  await press(way);
  await until('the panel hides', async () => !(await panel()));
  await person('move', AT);
  await until('the label', async () =>
    (await windows()).find((one) => one.title.startsWith(`${title} · Button`)),
  );
  await person('click', AT);
  await until('the panel comes back', panel);
  await until('the target is saved', () => saved().includes('"program"'));
}
export async function close() {
  await person('close', { window: await until('the panel', panel) });
  await until('the panel is closed', async () => !(await panel()));
}
/** What the program has kept in its file. */
export const saved = () => {
  const path = join(folder, 'openclick.json');
  return existsSync(path) ? readFileSync(path, 'utf8') : '{}';
};
/** Ends OpenClick, whatever it does. */
export async function kill() {
  // Without `exit`, PowerShell would call it a failure when there is nothing to stop.
  shell('Stop-Process -Name OpenClick -Force -ErrorAction SilentlyContinue; exit 0');
  await until('OpenClick is gone', () => !running().length);
}

/** Nothing arrives any more. What is under way may still come. */
export async function quiet({ count }) {
  await wait(250);
  const before = count().clicks;
  await wait(1000);
  assert.equal(count().clicks, before, 'it goes on');
}
export const counts = ({ count }, more, seconds = 15) => {
  const before = count().clicks;
  return until(`${more} clicks`, () => count().clicks >= before + more, seconds);
};

/** The icon next to the clock, also when Windows tucks it away. */
export async function icon() {
  const bar = (await windows()).find((one) => one.class === 'Shell_TrayWnd').window;
  const own = async (window) => (await look(window)).find((one) => /^OpenClick\b/.test(one.name));
  const hidden = async () => {
    const box = (await windows()).find((one) => /overflow/i.test(one.class));
    return box && own(box.window);
  };
  // Another click would close the box with the hidden ones.
  const there = (await own(bar)) ?? (await hidden());
  if (there) return there;
  const more = (await look(bar)).find((one) => /hidden icons/i.test(one.name));
  assert.ok(more, 'no icon: ' + JSON.stringify((await look(bar)).map(({ name }) => name)));
  await person('click', middle(more.area));
  return until('the icon among the hidden ones', hidden);
}
export async function menu() {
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

/** The list with the notices of Windows. It is in no list of windows, but it comes to the front.
 *  What is in it can come a moment later than the list itself. */
export async function notices(what, there) {
  const list = async (is) => {
    const parts = await look(await person('front'));
    return parts.some(is) && parts;
  };
  // The same keys would close it.
  if (!(await list((one) => one.id === 'NotificationCenterGrid')))
    await keys(KEYS.windows, 'N'.charCodeAt());
  return until(what, () => list(there));
}
/** The first notice, in that list. */
export async function told() {
  const ours = (one) => one.id === 'Title' && one.name.includes(say('closed'));
  await notices('the notice in the list', ours);
  picture('notices', { x: 1500, y: 0, w: 420, h: 1080 });
  await keys(KEYS.escape);
}
/** Minimizes the program with the target, and clicks on the notice that comes up. */
export async function waits(target) {
  // These machines keep notices in the list. A person at home sees them for a moment.
  const quieter = (one) => one.id === 'DoNotDisturbButton';
  const parts = await notices('the button that keeps notices away', quieter);
  if (parts.some((one) => one.name === 'Do not disturb is on'))
    await person('click', middle(parts.find(quieter).area));
  await keys(KEYS.escape);
  if (!(await thing('stop'))) await press('primary');
  await counts(target, 5);
  await close();
  await person('minimize', { window: target.window });
  const text = await until(
    'the notice on the screen',
    async () => {
      const window = await person('under', { x: 1740, y: 960 });
      const one = (await look(window)).find((one) => one.name?.includes(say('wait.edge')));
      // Windows tells what it says before it has given it a place.
      return one?.area[2] > one?.area[0] && one;
    },
    25,
  );
  picture('notice', { x: 1400, y: 700, w: 520, h: 380 });
  await person('click', middle(text.area));
  await until('the panel comes back', panel);
}

let broken = 0;
/** After a broken scene `repair` leaves OpenClick as the next one needs it. */
export async function scene(name, body, repair) {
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
    await repair().catch((error) => console.log(`        ${error.message}`));
  }
}
export function end() {
  console.log(broken ? `${broken} BROKEN` : 'every scene passed');
  finish(broken ? 1 : 0);
}
