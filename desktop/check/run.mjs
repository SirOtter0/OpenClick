// Clicks on real programs on a real Windows desktop, with the hand of OpenClick.
// CHECK_TOOLS=<folder of the examples> node run.mjs <family>
import assert from 'node:assert/strict';
import {
  chain,
  finish,
  hand,
  open,
  openDesk,
  page,
  person,
  picture,
  until,
  wait,
  weakHand,
  windows,
} from './stage.mjs';

const family = process.argv[2];
/** What draws the window decides when a click on a point arrives. */
const host = { firefox: 'firefox', forms: 'other', wpf: 'other' }[family] ?? 'page';
const tabs = ['chrome', 'edge', 'firefox'].includes(family);
/** Edge puts pages to sleep that nobody can see. */
const sleepy = family === 'edge';
/** How the label calls the program. */
const title =
  { chrome: 'Google Chrome', edge: 'Microsoft Edge', firefox: 'Firefox' }[family] ??
  (host === 'other' ? 'powershell' : 'electron');

const BOX = { x: 40, y: 40, w: 800, h: 700 };
const NOTES = { x: 900, y: 40, w: 800, h: 560 };
const IN_NOTES = { x: NOTES.x + 300, y: NOTES.y + 200 };
/** On the button of every program, with any scaling. */
const AT = { x: 238, y: 330 };
const TARGET = '000000000000000000000002';
const KEYS = {
  ...{ ctrl: 0x11, shift: 0x10, win: 0x5b, enter: 0x0d, escape: 0x1b, right: 0x27, down: 0x28 },
  ...{ d: 0x44, w: 0x57, f4: 0x73 },
};

const desk = await openDesk();
const target = await open(family);
const elsewhere = page('elsewhere');
let broken = 0;
/** Leaves the other desktop or tab, or turns the screen on. Also after a broken scene. */
let back;

async function scene(name, body) {
  const from = Date.now();
  try {
    await body();
    console.log(`ok      ${name} (${Date.now() - from} ms)`);
  } catch (error) {
    broken++;
    console.log(`BROKEN  ${name}: ${error.message.replaceAll('\n', ' ')}`);
    console.log(`        ${JSON.stringify(await hand('status'))}`);
    console.log(`        page ${JSON.stringify(target.count())}`);
    await hand('cancel');
    await hand('stop');
    await back?.();
  }
}

/** Goes somewhere else, and remembers how to come back. */
async function away(go, home) {
  back = async () => {
    back = undefined;
    await home();
  };
  await go();
}
const press = (...keys) => person('keys', { keys });
const otherDesktop = () =>
  away(
    async () => {
      await press(KEYS.win, KEYS.ctrl, KEYS.d);
      await wait(1500);
    },
    async () => {
      await press(KEYS.win, KEYS.ctrl, KEYS.f4);
      await wait(1000);
    },
  );
const otherTab = () =>
  away(
    async () => {
      target.tab('elsewhere');
      await until('the other tab', () => elsewhere.count().visibility === 'visible');
      await wait(1000);
      await person('click', IN_NOTES);
    },
    async () => {
      await person('click', { x: BOX.x + 600, y: BOX.y + 500 });
      await press(KEYS.ctrl, KEYS.w);
      await until('the first tab', () => target.count().visibility === 'visible');
      await person('click', IN_NOTES);
    },
  );
const otherPage = () =>
  away(
    async () => {
      target.order('go');
      await until('the other page', () => elsewhere.count().visibility === 'visible');
    },
    async () => {
      elsewhere.order('back');
      await until('the first page', () => target.count().visibility === 'visible');
    },
  );
const screenOff = () =>
  away(
    async () => {
      await person('screen', { on: false });
      await wait(2000);
    },
    () => person('screen', { on: true }),
  );

/** Everything in its place, the notes in front and the pointer in them. */
async function tidy() {
  // Windows brings the console of the other helpers to the front when a desktop is closed.
  for (const { class: kind, window } of await windows())
    if (kind === 'CASCADIA_HOSTING_WINDOW_CLASS') await person('minimize', { window });
  await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
  await person('place', { window: target.window, ...BOX });
  await person('place', { window: desk.notes, ...NOTES });
  await person('click', IN_NOTES);
}
const cover = (box) => person('place', { window: desk.cover, ...box });
const ALL = { x: 20, y: 20, w: 860, h: 760 };
/** Leaves the point in sight where that matters, and covers it where it does not. */
const PART =
  host === 'other' ? { x: 500, y: 20, w: 380, h: 760 } : { x: 20, y: 20, w: 320, h: 760 };

async function bind(way, button = 'left') {
  const { place, refused, error, took } = await hand('bind', { id: TARGET, ...AT });
  assert.ok(place, `not found: ${refused ?? error}`);
  if (way === 'auto' && button === 'left' && !place.control) {
    console.log(chain(AT));
    throw new Error(`no control: ${JSON.stringify(place)}`);
  }
  return { place, way, button, took };
}

/** Without a place it clicks where the pointer is. */
const profileOf = ({ place, way, button }, count, every) => ({
  ...{ id: '000000000000000000000001', name: 'Check', mode: 'click', unit: 'ms', delayMs: 0 },
  ...{ intervalMs: every, button, limit: { kind: 'count', value: count } },
  at: place ? 'targets' : 'pointer',
  targets: place ? [{ id: TARGET, place, way, button: null, intervalMs: null }] : [],
  sequence: { steps: [], loops: 1 },
});
/** One run. The counters are those since it started. */
async function start(bound, { count = 20, every = 50, ...more } = {}) {
  const before = { ...target.count() };
  const pointer = await person('pointer');
  const profile = { ...profileOf(bound, count, every), ...more };
  const { error } = await hand('start', { profile });
  assert.equal(error, undefined);
  const since = (name) => target.count()[name] - before[name];
  const status = async () => (await hand('status')).status;
  const reach = async (phase, why, seconds) => {
    let last;
    const there = async () => {
      last = await status();
      return last.phase === phase && last.why === why && last;
    };
    try {
      return await until('', there, seconds);
    } catch {
      throw new Error(`${phase} ${why} did not come: ${last.phase} ${last.why}`);
    }
  };
  return {
    since,
    status,
    reach,
    /** Nothing arrives while it waits. */
    async waits(why) {
      await reach('waiting', why);
      await wait(700);
      assert.deepEqual([(await status()).why, since('clicks')], [why, 0]);
    },
    /** It ends by itself, and the program has counted what was sent. */
    async ends({ clicks = count, sent = count, name = 'clicks', stay = true, why = 'limit' } = {}) {
      const { stats } = await reach('ended', why, (count * every) / 1000 + 15);
      assert.equal(stats.actions, sent, 'clicks sent');
      const wanted = Array.isArray(clicks) ? clicks : [clicks, clicks];
      await until('', () => since(name) >= wanted[0], 3).catch(() => {});
      await wait(300);
      const [least, most] = wanted;
      assert.ok(since(name) >= least && since(name) <= most, `${since(name)} of ${clicks} counted`);
      // Games can count fewer of the clicks that look like a key held down.
      assert.equal(target.count().pressed, before.pressed, 'the page takes them for keys');
      if (stay) assert.deepEqual(await person('pointer'), pointer, 'the pointer moved');
      // Only clicks of the mouse itself bring a window to the front.
      const { front } = await person('state', { window: target.window });
      assert.equal(front, !bound.place, 'the window in front');
      return stats;
    },
  };
}

/** Where the program thinks that the mouse has clicked, with a real mouse. */
async function byHand() {
  const { clicks } = target.count();
  await person('click', AT);
  await until('a click by hand', () => target.count().clicks === clicks + 1, 3);
  const { x, y } = target.count();
  await person('click', IN_NOTES);
  return [x, y];
}

async function points() {
  const point = () => bind('point');
  await scene('a point in sight', async () => {
    const place = await byHand();
    const run = await start(await point());
    // WPF does not listen to these messages.
    await run.ends({ clicks: family === 'wpf' ? 0 : 20 });
    if (family === 'wpf') return;
    const { x, y } = target.count();
    assert.ok(Math.abs(x - place[0]) <= 1 && Math.abs(y - place[1]) <= 1, `${x},${y} not ${place}`);
  });
  if (family === 'wpf') return;
  await scene('a point in a window that is partly covered', async () => {
    const bound = await point();
    await cover(PART);
    await (await start(bound)).ends();
  });
  await tidy();
  await scene('a point in a covered window', async () => {
    const bound = await point();
    await cover(ALL);
    const run = await start(bound);
    if (host !== 'firefox') {
      await run.waits('sight');
      await tidy();
    }
    await run.ends({ stay: host === 'firefox' });
  });
  await tidy();
  await scene('a point in a minimized window', async () => {
    const bound = await point();
    await person('minimize', { window: target.window });
    const run = await start(bound);
    if (host !== 'firefox') {
      await run.waits('sight');
      await tidy();
    }
    await run.ends({ stay: host === 'firefox' });
  });
  await tidy();
  await scene('a point on another desktop', async () => {
    const bound = await point();
    await otherDesktop();
    const run = await start(bound);
    if (host !== 'firefox') await run.waits('sight');
    await back();
    await run.ends();
  });
  await tidy();
  if (tabs) {
    await scene('a point behind another tab', async () => {
      const bound = await point();
      await otherTab();
      const others = elsewhere.count().clicks;
      const run = await start(bound);
      await run.waits('sight');
      await back();
      await run.ends({ stay: false });
      assert.equal(elsewhere.count().clicks, others, 'clicks in the other tab');
    });
    await tidy();
  }
  await scene('a point with the screen off', async () => {
    const bound = await point();
    await screenOff();
    const run = await start(bound);
    if (host === 'page') await run.waits('sight');
    else await run.ends();
    await back();
    await run.ends({ stay: false });
  });
  await tidy();
  if (host !== 'other') {
    await scene('a point in a page that goes elsewhere', async () => {
      const bound = await point();
      await otherPage();
      await wait(700);
      const others = elsewhere.count().clicks;
      const run = await start(bound);
      // Chrome and Edge keep the page for the way back, in a window that nobody can see.
      await run.waits(tabs && host === 'page' ? 'sight' : 'gone');
      assert.equal(elsewhere.count().clicks, others, 'clicks in the other page');
      await back();
      await run.ends();
    });
    await scene('a point in a page that loads again', async () => {
      const run = await start(await point(), { count: 40 });
      await until('', () => run.since('clicks') >= 5);
      target.order('reload');
      // What is sent while it loads can get lost.
      await run.ends({ clicks: [30, 40] });
    });
  }
  await scene('a point in a window that moves', async () => {
    const run = await start(await point());
    await until('', () => run.since('clicks') >= 5);
    await person('place', { window: target.window, ...BOX, x: BOX.x + 40, y: BOX.y + 30 });
    await run.ends();
  });
  await tidy();
  await scene('a point in a window with another size', async () => {
    const run = await start(await point());
    await until('', () => run.since('clicks') >= 5);
    await person('place', { window: target.window, ...BOX, w: 700, h: 600 });
    await run.reach('paused', 'resized');
    await point();
    await hand('resume');
    await run.ends();
  });
  await tidy();
  await scene('a point with 125 %', async () => {
    const run = await start(await point(), { count: 60 });
    await until('', () => run.since('clicks') >= 5);
    assert.equal(await person('scale', { percent: 125 }), true);
    await run.reach('paused', 'resized');
    await wait(1500);
    await tidy();
    await wait(500);
    const place = await byHand();
    await point();
    await hand('resume');
    await run.ends({ clicks: 61, stay: false });
    const { x, y } = target.count();
    assert.ok(Math.abs(x - place[0]) <= 1 && Math.abs(y - place[1]) <= 1, `${x},${y} not ${place}`);
  });
  for (const percent of [125, 150, 175])
    await scene(`a point that was chosen at ${percent} %`, async () => {
      assert.equal(await person('scale', { percent }), true);
      await wait(1500);
      await tidy();
      await wait(500);
      const place = await byHand();
      const run = await start(await point());
      await run.ends();
      const { x, y } = target.count();
      assert.ok(
        Math.abs(x - place[0]) <= 1 && Math.abs(y - place[1]) <= 1,
        `${x},${y} not ${place}`,
      );
    });
  await person('scale', { percent: 100 });
  await wait(1500);
  await tidy();
  await scene('right clicks', async () => {
    await (await start(await bind('auto', 'right'), { count: 10 })).ends({ name: 'right' });
  });
  await scene('middle clicks', async () => {
    await (await start(await bind('auto', 'middle'), { count: 10 })).ends({ name: 'middle' });
  });
  await scene('double clicks', async () => {
    const run = await start(await bind('auto', 'double'), { count: 3, every: 700 });
    await run.ends({ name: 'double' });
  });
  await scene('a point, a hundred times a second', async () => {
    const run = await start(await point(), { count: 300, every: 10 });
    const stats = await run.ends();
    console.log(`        ${stats.effectiveCps.toFixed(1)} per second`);
  });
  await scene('a point in a program that hangs', async () => {
    const run = await start(await point());
    await until('', () => run.since('clicks') >= 5);
    const over = person('suspend', { process: target.process, ms: 5000 });
    await run.reach('waiting', 'silent');
    assert.equal(await over, true);
    await run.ends();
  });
}

/** The person writes in the notes meanwhile. Nothing of it may get lost. */
async function writing(body) {
  const before = desk.text();
  const text = 'thequickbrownfoxjumps';
  const place = { x: NOTES.x + 100, y: NOTES.y + 100 };
  const work = person('work', { ...place, text, ms: 900 });
  await body();
  assert.equal(await work, 0, 'somebody else moved the pointer');
  await until('', () => desk.text() === before + text, 3).catch(() => {});
  assert.equal(desk.text(), before + text);
}

const reload = async () => {
  target.order('reload');
  await wait(1500);
};

async function presses() {
  const button = () => bind('auto');
  const ends = (run) => writing(() => run.ends({ stay: false }));
  /** In Edge it waits until somebody can see the page again. */
  const out = async (bound) => {
    const run = await start(bound);
    if (sleepy) await run.waits('edge');
    else await run.ends();
    await back();
    await run.ends({ stay: false });
  };
  await scene('a button in sight', async () => ends(await start(await button())));
  await scene('a button in a window that is partly covered', async () => {
    const bound = await button();
    await cover({ x: 20, y: 20, w: 320, h: 760 });
    await ends(await start(bound));
  });
  await tidy();
  await scene('a button in a covered window', async () => {
    const bound = await button();
    await away(async () => {
      await cover(ALL);
      await wait(500);
    }, tidy);
    if (sleepy) return out(bound);
    await ends(await start(bound));
    await back();
  });
  await tidy();
  await scene('a button in a minimized window', async () => {
    const bound = await button();
    await away(async () => {
      await person('minimize', { window: target.window });
      await wait(500);
    }, tidy);
    await out(bound);
  });
  await tidy();
  await scene('a button on another desktop', async () => {
    const bound = await button();
    await otherDesktop();
    await out(bound);
  });
  await tidy();
  if (tabs) {
    await scene('a button behind another tab', async () => {
      const bound = await button();
      await otherTab();
      const others = elsewhere.count().clicks;
      await out(bound);
      assert.equal(elsewhere.count().clicks, others, 'clicks in the other tab');
    });
    await tidy();
  }
  await scene('a button with the screen off', async () => {
    const bound = await button();
    await screenOff();
    await out(bound);
  });
  await tidy();
  await scene('a button, a hundred times a second', async () => {
    const run = await start(await button(), { count: 300, every: 10 });
    const stats = await run.ends();
    console.log(`        ${stats.effectiveCps.toFixed(1)} per second`);
  });
  await scene('a button in a program that hangs', async () => {
    // So fast that it is likely to hang in the middle of a press.
    const run = await start(await button(), { count: 300, every: 10 });
    await until('', () => run.since('clicks') >= 5);
    const over = person('suspend', { process: target.process, ms: 5000 });
    await run.reach('waiting', 'silent');
    assert.equal(await over, true);
    // Nobody knows whether the program took the one that was under way.
    await run.ends({ clicks: [299, 300] });
  });
  if (host === 'other') {
    await scene('a program that disables its button', async () => {
      const run = await start(await button(), { count: 40 });
      await until('', () => run.since('clicks') >= 5);
      await person('click', { x: AT.x + 310, y: AT.y - 50 });
      await wait(600);
      const before = run.since('clicks');
      await wait(200);
      assert.equal(run.since('clicks'), before, 'clicks on a disabled button');
      // The person has clicked in that window, so it is in front now.
      await person('click', IN_NOTES);
      // A press can be under way while the button is being disabled.
      await run.ends({ stay: false, clicks: [39, 40] });
    });
    return;
  }
  await scene('a page that draws its button again', async () => {
    const run = await start(await button());
    for (let time = 1; time <= 3; time++) {
      await until('', () => run.since('clicks') >= time * 4);
      target.order('redraw');
    }
    await run.ends({ clicks: [18, 20] });
  });
  // The browser hears a little later than the page that the button cannot be pressed. A press in
  // between counts as sent.
  const late = { clicks: [19, 20] };
  await scene('a page that hides its button', async () => {
    const run = await start(await button());
    await until('', () => run.since('clicks') >= 5);
    target.order('hide');
    await run.reach('waiting', 'gone');
    await run.ends(late);
  });
  await scene('a page that disables its button', async () => {
    const run = await start(await button(), { count: 40 });
    await until('', () => run.since('clicks') >= 5);
    target.order('disable');
    await run.ends({ clicks: [39, 40] });
  });
  await scene('a button among many with the same name', async () => {
    const bound = await button();
    target.order('many');
    await wait(3000);
    const run = await start(bound);
    await until('', () => run.since('clicks') >= 5);
    const from = Date.now();
    target.order('redraw');
    await run.ends({ clicks: [18, 20] });
    console.log(`        found again and finished in ${Date.now() - from} ms`);
  });
  await reload();
  await scene('a button without a name', async () => {
    target.order('nameless');
    await wait(500);
    const run = await start(await button());
    await until('', () => run.since('clicks') >= 5);
    target.order('redraw');
    await run.ends({ clicks: [18, 20] });
  });
  await reload();
  await scene('a button in a page that loads again', async () => {
    const run = await start(await button(), { count: 40 });
    await until('', () => run.since('clicks') >= 5);
    target.order('reload');
    // A page that is on its way out takes a press and does nothing with it.
    await run.ends({ clicks: [36, 40] });
  });
  await scene('a button in a page that goes elsewhere', async () => {
    const run = await start(await button(), { count: 40 });
    await until('', () => run.since('clicks') >= 5);
    await otherPage();
    await run.reach('waiting', 'gone');
    const others = elsewhere.count().clicks;
    await wait(1000);
    assert.equal(elsewhere.count().clicks, others, 'clicks in the other page');
    await back();
    await run.ends({ clicks: [36, 40] });
  });
  await scene('a button in a quiet page that goes elsewhere', async () => {
    // The browser keeps such a page as it is, and takes presses for it all the same.
    const run = await start(await button(), { count: 3, every: 2500 });
    await until('', () => run.since('clicks') === 1);
    await wait(500);
    await otherPage();
    await run.reach('waiting', 'gone');
    assert.equal((await run.status()).stats.actions, 1);
    await back();
    await run.ends();
  });
}

/** Clicks with the mouse itself, where the pointer is. */
async function pointers() {
  /** The hand of the person rests on the button. */
  const here = async (button = 'left') => {
    await person('move', AT);
    return { button };
  };
  const taskbar = async () => {
    const [, top, right, bottom] = (await windows()).find(
      (one) => one.class === 'Shell_TrayWnd',
    ).area;
    return { x: right - 600, y: Math.round((top + bottom) / 2) };
  };
  await scene('the pointer on a button', async () => {
    const place = await byHand();
    await (await start(await here())).ends();
    const { x, y } = target.count();
    assert.deepEqual([x, y], place, 'the clicks are elsewhere');
  });
  for (const name of ['right', 'middle'])
    await scene(`${name} clicks at the pointer`, async () => {
      await (await start(await here(name), { count: 10 })).ends({ name });
    });
  await scene('double clicks at the pointer', async () => {
    const run = await start(await here('double'), { count: 3, every: 700 });
    await run.ends({ name: 'double' });
  });
  await scene('the buttons of the mouse are swapped', async () => {
    const swap = (on) => () => person('swap', { on });
    await away(swap(true), swap(false));
    await (await start(await here())).ends();
    await (await start(await here('right'), { count: 10 })).ends({ name: 'right' });
    await back();
  });
  await scene('a sequence at the pointer', async () => {
    const click = { kind: 'click', targetId: null, button: null, intervalMs: null };
    const steps = [
      { ...click, repeat: 3 },
      { kind: 'wait', ms: 300 },
      { ...click, repeat: 1 },
    ];
    const more = { mode: 'sequence', limit: { kind: 'infinite' }, sequence: { steps, loops: 2 } };
    await (await start(await here(), { count: 8, ...more })).ends({ why: 'done' });
  });
  await scene('the pointer, a hundred times a second', async () => {
    const run = await start(await here(), { count: 300, every: 10 });
    const stats = await run.ends();
    console.log(`        ${stats.effectiveCps.toFixed(1)} per second`);
  });
  await scene('the clicks follow the pointer', async () => {
    const run = await start(await here(), { count: 60 });
    await until('', () => run.since('clicks') >= 5);
    await person('move', IN_NOTES);
    await wait(300);
    const before = run.since('clicks');
    const { stats } = await run.status();
    await wait(500);
    assert.equal(run.since('clicks'), before, 'clicks where the pointer was');
    assert.ok((await run.status()).stats.actions > stats.actions, 'it has stopped');
    assert.equal(await person('front'), desk.notes);
    await person('move', AT);
    await run.ends({ clicks: [10, 50], sent: 60 });
  });
  await scene('the taskbar and the desktop get no clicks', async () => {
    for (const at of [await taskbar(), { x: 1800, y: 900 }]) {
      await person('move', at);
      const front = await person('front');
      const run = await start({ button: 'left' });
      await run.waits('away');
      assert.equal((await run.status()).stats.actions, 0);
      assert.equal(await person('front'), front, 'it has clicked');
      await person('move', AT);
      await run.ends({ stay: false });
    }
  });
  await scene('it passes over the taskbar and goes on', async () => {
    const run = await start(await here(), { count: 40 });
    await until('', () => run.since('clicks') >= 5);
    await person('move', await taskbar());
    await run.reach('waiting', 'away');
    const { actions } = (await run.status()).stats;
    await wait(700);
    assert.equal((await run.status()).stats.actions, actions);
    await person('move', AT);
    // One click can come between the look at the window and the pointer that has just moved.
    await run.ends({ clicks: [39, 40], sent: 40 });
  });
  await scene('a key holds the clicks back for a moment', async () => {
    const run = await start(await here(), { count: 60 });
    await until('', () => run.since('clicks') >= 5);
    await person('hold', { key: KEYS.ctrl, times: 1 });
    await wait(120);
    const before = run.since('clicks');
    await wait(180);
    assert.equal(run.since('clicks'), before, 'it clicks with Control');
    // After that it is part of the game.
    await until('clicks with Control', () => run.since('clicks') >= before + 5, 3);
    await person('release', { key: KEYS.ctrl });
    await run.ends();
  });
  await scene('nothing comes in between while the person holds a button', async () => {
    const run = await start(await here(), { count: 40 });
    await until('', () => run.since('clicks') >= 5);
    await person('drag', { on: true });
    await wait(150);
    const before = run.since('clicks');
    await wait(700);
    assert.equal(run.since('clicks'), before, 'it clicks');
    assert.equal((await run.status()).phase, 'running');
    await person('drag', { on: false });
    await run.ends();
  });
  await scene('Stop works while the program under the pointer hangs', async () => {
    const run = await start(await here(), { count: 1000 });
    await until('', () => run.since('clicks') >= 5);
    const over = person('suspend', { process: target.process, ms: 3000 });
    await wait(1000);
    const from = Date.now();
    await hand('stop');
    const { phase, stats } = await run.status();
    console.log(`        stopped in ${Date.now() - from} ms`);
    assert.equal(phase, 'ended');
    assert.ok(Date.now() - from < 500, 'Stop has to wait');
    assert.equal(await over, true);
    // What was sent waits in the program.
    await until('the last clicks', () => run.since('clicks') === stats.actions, 5);
    await wait(700);
    assert.equal(run.since('clicks'), stats.actions);
  });
  if (family !== 'forms') return;
  await scene('a program that runs as administrator', async () => {
    const weak = await weakHand();
    const told = async () => {
      const { status, heard } = await weak('status');
      return { ...status, heard };
    };
    try {
      assert.equal((await weak('bind', { id: TARGET, ...AT })).refused, 'Administrator');
      const { clicks } = target.count();
      const { error } = await weak('start', { profile: profileOf(await here(), 20, 50) });
      assert.equal(error, undefined);
      await until('it waits', async () => (await told()).why === 'administrator');
      const { heard, stats } = await until('it says so', async () => {
        const now = await told();
        return now.heard.length && now;
      });
      assert.deepEqual([heard, stats.actions], [['Waiting(Administrator)'], 0]);
      assert.equal(target.count().clicks, clicks);
      await weak('stop');
    } finally {
      weak.leave();
    }
  });
}

const drawn = async () => (await windows()).filter((one) => one.class === 'OpenClickOverlay');
const says = (text) =>
  until(
    `the label "${text}"`,
    async () => (await drawn()).find((one) => one.title && one.title.startsWith(text)),
    8,
  );
/** Begins with the pointer where it is, as on the button of the panel. */
const begin = async (button = 'left') => {
  await hand('choose', { id: TARGET, button });
  await says('');
};
/** A click at the same place that comes sooner is the second one of a double click. */
const choose = async (button) => {
  await begin(button);
  await wait(600);
};
const chosen = async () => {
  const over = async () => {
    const answer = await hand('chosen');
    return !answer.choosing && answer;
  };
  const { place } = await until('the choice', over, 8);
  assert.deepEqual(await drawn(), [], 'something is left on the screen');
  return place;
};

/** The person points at the target, with the notes in front as always. */
async function choices() {
  const id = 'cookie';
  let first;
  await scene('choosing with the mouse', async () => {
    const { clicks } = target.count();
    await choose();
    await person('move', AT);
    const label = await says(`${title} · Button`);
    assert.ok(label.area[2] - label.area[0] > 200, `the label is cut: ${label.area}`);
    const frame = (await drawn()).find((one) => !one.title);
    const [left, top, right, bottom] = frame.area;
    assert.deepEqual([right - left, bottom - top], [312, 312], 'the frame');
    assert.ok(left < AT.x && AT.x < right && top < AT.y && AT.y < bottom, 'the frame is elsewhere');
    picture(`${family}-button`, { x: 40, y: 40, w: 700, h: 520 });
    await person('click', AT);
    first = await chosen();
    assert.equal(first?.control?.id, id);
    await wait(500);
    assert.equal(target.count().clicks, clicks, 'the program got the click');
    assert.equal(await person('front'), desk.notes, 'another window came to the front');
  });
  await scene('choosing with a double click', async () => {
    const { clicks } = target.count();
    // The pointer comes from the button of the panel, and this person is quick.
    await person('move', IN_NOTES);
    await begin();
    await person('move', AT);
    await says(`${title} · Button`);
    await person('click', { ...AT, times: 2 });
    assert.equal((await chosen())?.control?.id, id);
    await wait(700);
    assert.equal(target.count().clicks, clicks, 'the program got a click');
    // The next one is for the program again.
    await person('click', AT);
    await until('the click', () => target.count().clicks === clicks + 1, 3);
    await person('click', IN_NOTES);
  });
  await scene('choosing with the keyboard', async () => {
    await person('move', AT);
    // The finger is still on the key that pressed the button of the panel.
    await person('hold', { key: KEYS.enter, times: 5 });
    await choose();
    await person('hold', { key: KEYS.enter, times: 10 });
    await says(`${title} · Button`);
    assert.equal((await hand('chosen')).choosing, true, 'Enter was not let go yet');
    await person('release', { key: KEYS.enter });
    for (let time = 0; time < 3; time++) await press(KEYS.right);
    await press(KEYS.shift, KEYS.down);
    assert.deepEqual(await person('pointer'), [AT.x + 3, AT.y + 10]);
    // It counts when the key comes up, so that the panel does not come back under the finger.
    await person('hold', { key: KEYS.enter, times: 10 });
    assert.equal((await hand('chosen')).choosing, true, 'Enter is still down');
    await person('release', { key: KEYS.enter });
    const place = await chosen();
    assert.equal(place?.control?.id, id);
    assert.deepEqual(place.point, { x: first.point.x + 3, y: first.point.y + 10 });
  });
  await scene('choosing a place for the right button', async () => {
    await person('move', IN_NOTES);
    await choose('right');
    await person('move', AT);
    await says(`${title} · Point`);
    picture(`${family}-point`, { x: 40, y: 40, w: 700, h: 520 });
    await person('click', AT);
    assert.deepEqual((await chosen())?.point, first.point);
  });
  await scene('giving up', async () => {
    await choose();
    await says(`${title} · Button`);
    await press(KEYS.escape);
    assert.equal(await chosen(), null);
    // The mouse and the keys belong to the person again.
    await byHand();
    const before = desk.text();
    await press(KEYS.enter);
    await until('Enter in the notes', () => desk.text() === `${before}\r\n`, 3);
  });
  await scene('the desktop and the taskbar cannot be chosen', async () => {
    const bar = (await windows()).find((one) => one.class === 'Shell_TrayWnd');
    const [, top, right, bottom] = bar.area;
    await person('move', { x: 1800, y: 900 });
    await choose();
    await says('The desktop and the taskbar');
    const at = { x: right - 600, y: Math.round((top + bottom) / 2) };
    await person('move', at);
    await wait(300);
    await says('The desktop and the taskbar');
    picture(`${family}-taskbar`, { x: right - 1000, y: bottom - 300, w: 700, h: 300 });
    // The person can still use them, to find the window that they want.
    await person('click', at);
    await until('the taskbar', async () => (await person('front')) === bar.window, 3);
    assert.equal((await hand('chosen')).choosing, true);
    await hand('cancel');
    assert.equal(await chosen(), null);
  });
}

async function general() {
  if (family !== 'forms') return;
  await scene('a button that opens a question', async () => {
    const at = { x: AT.x + 300, y: AT.y - 200 };
    const { place } = await hand('bind', { id: TARGET, ...at });
    assert.equal(place?.control?.id, 'ask');
    const run = await start({ place, way: 'auto', button: 'left' }, { count: 2, every: 100 });
    await until('the question', () => run.since('clicks') === 1);
    await wait(4000);
    assert.equal(run.since('clicks'), 1);
    for (const [clicks, end] of [
      [2, 'the second question'],
      [2, 'no more'],
    ]) {
      const question = await until(end, async () =>
        (await windows()).find((one) => one.title.endsWith('question')),
      );
      await person('close', { window: question.window });
      await until(end, () => run.since('clicks') === clicks, 10);
    }
    await run.reach('ended', 'limit');
  });
  await scene('the computer slept', async () => {
    // Slowly, because a press that takes so long would be blamed on the program.
    const run = await start(await bind('auto'), { count: 400, every: 1000 });
    await wait(500);
    assert.equal(await person('suspend', { process: hand.process, ms: 12_000 }), true);
    await run.reach('paused', 'slept');
    const { heard } = await hand('status');
    assert.deepEqual(heard, ['Paused(Slept)']);
    await hand('stop');
  });
}

async function last() {
  await scene('the computer is locked while it clicks at the pointer', async () => {
    await person('move', AT);
    const run = await start({ button: 'left' }, { count: 1000 });
    await until('', () => run.since('clicks') >= 5);
    await person('lock');
    await run.reach('paused', 'locked');
    const { actions } = (await run.status()).stats;
    // Whoever resumes it there gets the same.
    await hand('resume');
    await run.reach('paused', 'locked');
    await wait(700);
    assert.equal((await run.status()).stats.actions, actions);
    await hand('stop');
  });
  await wait(3000);
  await scene('a point with the computer locked', async () => {
    const run = await start({ ...locked, way: 'point' });
    if (host === 'firefox') return run.ends();
    await run.waits('sight');
    await hand('stop');
  });
  await scene('a button with the computer locked', async () => {
    const run = await start(locked);
    if (!sleepy) return run.ends();
    await run.waits('edge');
    await hand('stop');
  });
  await scene('the program is closed', async () => {
    const run = await start(locked, { count: 400 });
    await wait(500);
    await person('close', { window: target.window });
    await run.reach('ended', 'closed');
  });
}

await tidy();
await wait(1000);
await scene('the target is found', async () => {
  const { place, took } = await bind('auto');
  console.log(`        ${JSON.stringify(place)} in ${took} ms`);
});
await choices();
await tidy();
await points();
await tidy();
await presses();
await general();
await tidy();
await pointers();
await tidy();
let locked;
await scene('the target is found once more', async () => {
  locked = await bind('auto');
});
if (locked) await last();
if (broken) console.log((await windows()).map((one) => JSON.stringify(one)).join('\n'));
console.log(broken ? `${broken} BROKEN` : 'every scene passed');
finish(broken ? 1 : 0);
