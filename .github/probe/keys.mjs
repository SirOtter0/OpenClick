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

const trace = {
  async count(ms) {
    const before = target.count().clicks;
    await wait(ms);
    return target.count().clicks - before;
  },
};
const cases = {
  'the key is let go when the panel is gone, soon': { late: true, after: 0 },
  'the same, more than two seconds later': { late: true, after: 2600 },
  'a short press, soon': { late: false, after: 0 },
  'chosen with the mouse, soon': { mouse: true, after: 0 },
};
const wrong = {};
for (let round = 1; round <= 4; round++)
  for (const [name, how] of Object.entries(cases)) {
    await p.kill();
    rmSync(p.folder, { recursive: true, force: true });
    s.launch(p.program);
    await until('the panel', p.panel, 60);
    await p.ready('pick');
    const focused = async () => (await p.look(await p.panel())).findLast((one) => one.focused)?.id;
    const to = async (id) => {
      for (let times = 0; times < 60 && (await focused()) !== id; times++) {
        await p.keys(KEYS.tab);
        await wait(60);
      }
    };
    await wait(700);
    await to('pick');
    const from = Date.now();
    if (how.mouse) await p.press('pick');
    else if (how.late) await person('hold', { key: KEYS.enter, times: 1 });
    else await p.keys(KEYS.enter);
    await until('the panel hides', async () => !(await p.panel()));
    const hidden = Date.now() - from;
    if (how.late) await person('release', { key: KEYS.enter });
    await person('move', AT);
    await wait(100);
    await p.keys(KEYS.enter);
    await until('the panel comes back', p.panel);
    await to('primary');
    await wait(Math.max(0, from + how.after - Date.now()));
    const passed = Date.now() - from;
    await p.keys(KEYS.enter);
    const clicks = await trace.count(1500);
    console.log(
      `round ${round} · ${name}: hidden after ${hidden} ms, Enter after ${passed} ms, ${clicks} clicks`,
    );
    if (!clicks) wrong[name] = (wrong[name] ?? 0) + 1;
  }
console.log(`rounds without clicks: ${JSON.stringify(wrong)}`);
await p.kill();
process.exit(0);
