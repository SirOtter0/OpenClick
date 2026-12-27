// The shortcuts, and OpenClick without a mouse, on a real Windows desktop.
// CHECK_TOOLS=<folder of the examples> node keys.mjs <OpenClick.exe> <family>
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import {
  AT,
  BOX,
  KEYS,
  NOTES,
  close,
  counts,
  end,
  family,
  folder,
  keys,
  kill,
  look,
  panel,
  press,
  program,
  quiet,
  reads,
  ready,
  rest,
  saved,
  say,
  scene as play,
  thing,
} from './panel.mjs';
import { launch, open, openDesk, person, picture, until, wait } from './stage.mjs';

const desk = await openDesk();
const target = await open(family);
const held = (key) => [KEYS.ctrl, KEYS.shift, key];
const names = (key) => `Ctrl + Shift + ${key}`;

const focused = async () => {
  const window = await panel();
  // The page itself has the focus too.
  return window && (await look(window)).findLast((one) => one.focused)?.id;
};
/** Goes there with the tab key. */
async function to(id) {
  await ready(id);
  for (let times = 0; times < 60; times++) {
    if ((await focused()) === id) return;
    await keys(KEYS.tab);
    await wait(60);
  }
  throw new Error(`the tab key does not reach "${id}"`);
}
/** The person gives one of the shortcuts other keys. */
async function change(which, key, name) {
  await press(`keys-${which}`);
  await until('the field has the focus', async () => (await focused()) === 'new-keys');
  await keys(...held(key));
  await reads(say('keys.good', { keys: names(name) }));
  await press('ok');
  await until(
    'the keys are saved',
    () => JSON.parse(saved()).keys[which] === `Control+Shift+${name}`,
  );
  await until('the dialog is closed', async () => !(await thing('new-keys')));
}
const scene = (name, body) =>
  play(name, body, async () => {
    await person('free');
    await kill();
    launch(program);
    await ready('settings');
  });

await person('place', { window: desk.cover, x: 900, y: 640, w: 400, h: 200 });
await person('place', { window: target.window, ...BOX });
await person('place', { window: desk.notes, ...NOTES });
await rest();

await scene('the keyboard alone, from choosing to stopping', async () => {
  launch(program);
  await until('the panel', panel, 60);
  await to('pick');
  const before = target.count().clicks;
  await keys(KEYS.enter);
  await until('the panel hides', async () => !(await panel()));
  // Close to the button. The rest of the way with the arrows.
  await person('move', { x: AT.x - 22, y: AT.y });
  for (let time = 0; time < 2; time++) await keys(KEYS.shift, KEYS.right);
  for (let time = 0; time < 2; time++) await keys(KEYS.right);
  assert.deepEqual(await person('pointer'), [AT.x, AT.y]);
  await keys(KEYS.enter);
  await until('the panel comes back', panel);
  await until('the target is saved', () => saved().includes('"program"'));
  await to('primary');
  await keys(KEYS.enter);
  await counts(target, 5);
  await to('stop');
  await keys(KEYS.enter);
  await quiet(target);
  assert.ok(target.count().clicks > before);
});
/** Enter on "Choose where", as a person who has the panel for the first time. */
async function first() {
  await kill();
  rmSync(folder, { recursive: true, force: true });
  launch(program);
  await until('the panel', panel, 60);
  await to('pick');
  await keys(KEYS.enter);
  await until('the panel hides', async () => !(await panel()));
  await person('move', AT);
}
await scene('Enter starts at once after a click has chosen', async () => {
  await first();
  // A click at once would be the second half of a double click.
  await wait(700);
  await person('click', AT);
  await until('the panel comes back', panel);
  // Not two seconds after the Enter before.
  await to('primary');
  await keys(KEYS.enter);
  await counts(target, 5, 5);
  await press('stop');
  await quiet(target);
});
await scene('Enter that is held for long chooses and does no more', async () => {
  await first();
  // So long that the browser has forgotten the Enter before.
  await wait(2500);
  const before = target.count().clicks;
  await person('hold', { key: KEYS.enter, times: 40 });
  await person('release', { key: KEYS.enter });
  await until('the panel comes back', panel);
  await ready('primary');
  await wait(1000);
  assert.equal(await thing('stop'), undefined, 'it has started');
  assert.equal(target.count().clicks, before);
  await press('primary');
  await counts(target, 5);
  await press('stop');
  await quiet(target);
});
await scene('Stop gets other keys, and the old ones are free', async () => {
  await press('settings');
  picture(`${family}-settings`, { x: 700, y: 150, w: 520, h: 760 });
  await change('stop', KEYS.f9, 'F9');
  // Each of them is drawn as a key.
  await until('the new keys', async () =>
    /Ctrl\W+Shift\W+F9/.test((await thing('keys-stop')).name),
  );
  assert.equal(await person('grab', { key: KEYS.f8 }), true, 'OpenClick still has the old ones');
  await person('free');
  await press('back');
  await press('primary');
  await counts(target, 5);
  await close();
  await rest();
  await keys(...held(KEYS.f8));
  await counts(target, 10);
  await keys(...held(KEYS.f9));
  await quiet(target);
});
await scene('the other keys start, pause and go on', async () => {
  assert.equal(await launch(program), 0);
  await ready('primary');
  await rest();
  for (let time = 0; time < 2; time++) {
    await keys(...held(KEYS.f7));
    await counts(target, 5);
    await keys(...held(KEYS.f7));
    await quiet(target);
  }
  await keys(...held(KEYS.f7));
  await counts(target, 5);
  await keys(...held(KEYS.f9));
  await quiet(target);
});
await scene('they open the panel when there is something to ask', async () => {
  await kill();
  launch(program);
  await ready('primary');
  await rest();
  const before = target.count().clicks;
  await keys(...held(KEYS.f7));
  await ready('ok');
  await reads(say('ask.one'));
  assert.equal(await person('front'), await panel(), 'the panel is not in front');
  await wait(500);
  assert.equal(target.count().clicks, before, 'it has clicked before the answer');
  await press('ok');
  await counts(target, 5);
  await keys(...held(KEYS.f9));
  await quiet(target);
});
await scene('another program has the keys of Stop', async () => {
  await kill();
  assert.equal(await person('grab', { key: KEYS.f9 }), true);
  launch(program);
  await ready('primary');
  await reads(say('taken', { keys: names('F9') }));
  picture(`${family}-taken`, { x: 700, y: 150, w: 520, h: 760 });
  await press('to-settings');
  await until('the row says it too', () => thing('taken-stop'));
  await change('stop', KEYS.f8, 'F8');
  assert.equal(await thing('taken-stop'), undefined);
  await person('free');
  await press('back');
  await press('primary');
  await press('ok');
  await counts(target, 5);
  await close();
  await rest();
  await keys(...held(KEYS.f8));
  await quiet(target);
});
end();
