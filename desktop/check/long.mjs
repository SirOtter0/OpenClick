// Twenty minutes with the panel closed. The person writes somewhere else, and nobody sees the
// program that gets the clicks, or only a strip of it. At the pointer nobody can write elsewhere,
// so there the person only moves it a little. It takes that long, so only a commit with [long]
// asks for it.
// CHECK_TOOLS=<folder of the examples>
//   node long.mjs <OpenClick.exe> <family> <covered|minimized|partly covered|at the pointer>
import assert from 'node:assert/strict';
import {
  AT,
  BOX,
  KEYS,
  NOTES,
  choose,
  close,
  counts,
  end,
  family,
  keys,
  kill,
  panel,
  press,
  program,
  quiet,
  ready,
  rest,
  running,
  saved,
  say,
  says,
  scene,
} from './panel.mjs';
import { launch, open, openDesk, person, until, wait } from './stage.mjs';

const how = process.argv[4];
const CLICKS = 12_000;
const pointer = how === 'at the pointer';
const PER_SECOND = 10;
const MINUTE = 60_000;

const desk = await openDesk();
const target = await open(family);
target.order?.('busy');
await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
await person('place', { window: target.window, ...BOX });
await person('place', { window: desk.notes, ...NOTES });
await rest();

await scene(
  `twenty minutes, ${how}`,
  async () => {
    launch(program);
    await until('the panel', panel, 60);
    if (pointer) await press('at-pointer');
    else await choose();
    await press('limit');
    await press('limit-count');
    await press('limit-value');
    await keys(KEYS.ctrl, 'A'.charCodeAt());
    for (const digit of String(CLICKS)) await keys(digit.charCodeAt());
    await press('ok');
    const before = target.count().clicks;
    await press('primary');
    if (pointer) await ready('stop');
    else await counts(target, 5);
    assert.ok(saved().includes(`"value":${CLICKS}`), 'the limit is another one');
    await close();
    const cover = (w) => person('place', { window: desk.cover, x: 20, y: 20, w, h: 760 });
    if (pointer) await person('move', AT);
    else {
      if (how === 'minimized') await person('minimize', { window: target.window });
      else await cover(how === 'covered' ? 860 : 760);
      await rest();
    }

    const arrived = () => target.count().clicks - before;
    const [from, early] = [Date.now(), arrived()];
    let over;
    const all = until('all the clicks', () => arrived() >= CLICKS, 22 * 60).then(
      () => (over = Date.now()),
      (error) => ((over = Date.now()), error),
    );
    const uses = [];
    let text = '';
    let strays = 0;
    while (!over) {
      const [use] = running();
      uses.push(use);
      console.log(
        `        ${((Date.now() - from) / MINUTE).toFixed(1)} min: ${arrived()} clicks,`,
        `${use?.megabytes.toFixed(1)} MB, ${use?.seconds.toFixed(1)} s of the processor`,
      );
      const next = Date.now() + MINUTE;
      if (pointer) {
        const place = { x: AT.x + (uses.length % 5), y: AT.y };
        await person('move', place);
        await wait(20_000);
        const [x, y] = await person('pointer');
        strays += x === place.x && y === place.y ? 0 : 1;
      } else {
        const word = 'whilethepersonwrites';
        strays += await person('work', {
          x: NOTES.x + 100,
          y: NOTES.y + 100,
          text: word,
          ms: 20_000,
        });
        text += word;
      }
      while (!over && Date.now() < next) await wait(250);
    }
    assert.ok(!((await all) instanceof Error), `only ${arrived()} clicks arrived`);
    await quiet(target);
    const speed = (CLICKS - early) / ((over - from) / 1000);
    console.log(`        ${arrived()} clicks, ${speed.toFixed(3)} per second`);
    assert.equal(arrived(), CLICKS);
    assert.equal(target.count().pressed ?? 0, 0, 'the page takes them for keys');
    assert.ok(Math.abs(speed / PER_SECOND - 1) < 0.01, 'another speed');
    assert.equal(strays, 0, 'somebody else moved the pointer');
    assert.equal(desk.text(), text);
    // The first minutes load what it needs. After that it does not grow.
    const [some, last] = [uses[2], uses.at(-1)];
    assert.ok(last.megabytes < some.megabytes + 2, 'it needs more and more memory');
    assert.equal(await launch(program), 0);
    await says(say('end.limit'));
  },
  kill,
);
end();
