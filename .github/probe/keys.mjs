// Temporary: what happens between Enter on Start and the first click, with the package of the store.
import { rmSync } from 'node:fs';
import * as p from '../../desktop/check/panel.mjs';
import * as s from '../../desktop/check/stage.mjs';

const { person, until, wait } = s;
const { KEYS, AT } = p;
const desk = await s.openDesk();
const target = await s.open(p.family);
await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
await person('place', { window: target.window, ...p.BOX });
await person('place', { window: desk.notes, ...p.NOTES });
await p.rest();

const state = async () => {
  const window = await p.panel();
  if (!window) return 'no panel';
  const all = await p.look(window);
  const focus = all.filter((one) => one.focused).map((one) => one.id || one.name);
  const front = (await s.windows())[0];
  const voice = all.find((one) => one.id === 'voice')?.words;
  return `focus ${focus.join('>')} · says "${voice}" · first window "${front.title || front.class}"`;
};
/** Tells every change for some time. */
async function trace(what, ms) {
  const from = Date.now();
  const before = target.count().clicks;
  let last;
  while (Date.now() - from < ms) {
    const clicks = target.count().clicks - before;
    const now = `${clicks ? 'clicks' : 'no click'} · ${await state()}`.replace(/\d+ clicks/g, 'n');
    if (now !== last) console.log(`   ${what} +${Date.now() - from} ms: ${clicks} · ${now}`);
    last = now;
  }
  return target.count().clicks - before;
}
let bad = 0;
for (let round = 1; round <= 5; round++) {
  await p.kill();
  rmSync(p.folder, { recursive: true, force: true });
  s.launch(p.program);
  await until('the panel', p.panel, 60);
  const focused = async () => (await p.look(await p.panel())).findLast((one) => one.focused)?.id;
  const way = [];
  const to = async (id) => {
    await p.ready(id);
    way.length = 0;
    for (let times = 0; times < 60; times++) {
      const on = await focused();
      way.push(on);
      if (on === id) return;
      await p.keys(KEYS.tab);
      await wait(60);
    }
    throw new Error(`the tab key does not reach "${id}": ${way}`);
  };
  await to('pick');
  await p.keys(KEYS.enter);
  await until('the panel hides', async () => !(await p.panel()));
  await person('move', { x: AT.x - 22, y: AT.y });
  for (let time = 0; time < 2; time++) await p.keys(KEYS.shift, KEYS.right);
  for (let time = 0; time < 2; time++) await p.keys(KEYS.right);
  await p.keys(KEYS.enter);
  await until('the panel comes back', p.panel);
  await until('the target is saved', () => p.saved().includes('"program"'));
  await to('primary');
  console.log(`round ${round}: ${way.join(' ')} · ${await state()}`);
  await p.keys(KEYS.enter);
  if ((await trace('Enter', 5000)) >= 5) continue;
  bad++;
  console.log(`   the library: ${p.saved().replace(/\s+/g, ' ').slice(0, 1200)}`);
  await p.keys(KEYS.enter);
  if (await trace('Enter again', 4000)) continue;
  await p.press('primary');
  await trace('the mouse', 4000);
}
console.log(`${bad} of 5 rounds without clicks`);
await p.kill();
process.exit(0);
