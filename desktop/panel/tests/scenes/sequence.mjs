// Clicks and waits one after another.
import assert from 'node:assert/strict';
import { COOKIE, cookie, es, inspect, library, picture, scene } from '../stage.mjs';

const click = (more) => ({
  ...{ kind: 'click', targetId: COOKIE, button: null, intervalMs: null, repeat: 1 },
  ...more,
});
const sequence = (steps, change = () => {}) =>
  library((profile, all) => {
    profile.mode = 'sequence';
    profile.sequence.steps = steps;
    change(profile, all);
  });
const heading = (p) => p.page.locator('dialog h2').textContent();
const closed = (p) => p.page.waitForFunction(() => !document.querySelector('dialog[open]'));

scene('a sequence from nothing', {}, async (p) => {
  await p.click('mode-sequence');
  await p.until((profile) => profile.mode === 'sequence');
  // The mouse and its speed belong to simple clicks.
  for (const id of ['primary', 'button-left', 'rate', 'rate-slider', 'limit'])
    assert.equal(await p.count(id), 0, id);
  assert.equal(await p.text('line'), es('steps.help'));
  await picture(p.page, 'sequence-empty');
  await inspect(p.page, 'an empty sequence');
  await p.click('add-steps');
  assert.equal(await p.title(), 'Pasos');
  await p.click('add-click');
  assert.equal(await heading(p), 'Añadir un clic');
  assert.deepEqual(
    [await p.chosen('edit'), await p.value('repeat-step'), await p.count('edit-speed')],
    ['left', '1', 0],
  );
  assert.equal(await p.value('step-target'), COOKIE);
  await p.write('repeat-step', '2');
  await p.click('more');
  await p.page.keyboard.press('Enter');
  await p.until((profile) => profile.sequence.steps.length === 1);
  assert.equal(await p.focused(), 'add-click');
  await p.click('add-wait');
  assert.equal(await heading(p), 'Añadir una espera');
  assert.equal(await p.value('wait'), '0.5');
  await p.write('wait', '1.5');
  await p.click('ok');
  await p.until((profile) => profile.sequence.steps.length === 2);
  const { sequence } = await p.profile();
  assert.deepEqual(sequence, {
    steps: [click({ repeat: 3 }), { kind: 'wait', ms: 1500 }],
    loops: 1,
  });
  assert.deepEqual(
    [await p.text('edit-1'), await p.text('edit-2')],
    // The only target is not worth a word.
    ['3 clics', 'Esperar 1,5 segundos'],
  );
  await p.click('back');
  assert.equal(await p.name('strip'), '2 pasos');
  assert.deepEqual(await p.page.locator('.strip .bead').allTextContents(), ['×3', '1,5 s']);
  assert.deepEqual([await p.enabled('primary'), await p.count('try')], [true, 0]);
  assert.equal(await p.text('limit'), '1 vuelta');
  await p.click('steps');
  assert.equal(await p.title(), 'Pasos');
  await p.click('back');
  assert.equal(await p.focused(), 'steps');
  // The pictures of the steps lead there too.
  await p.page.locator('.strip').click();
  assert.equal(await p.title(), 'Pasos');
  await p.click('back');
  await p.click('mode-click');
  await p.until(({ mode }) => mode === 'click');
  assert.equal(await p.chosen('button'), 'left');
});

scene('a step that is given up changes nothing', { library: sequence([click()]) }, async (p) => {
  await p.click('steps');
  await p.asked();
  await p.click('edit-1');
  assert.equal(await heading(p), 'Paso 1');
  await p.write('repeat-step', '7');
  await p.click('edit-right');
  await p.page.keyboard.press('Escape');
  await closed(p);
  assert.deepEqual(await p.asked(), []);
  assert.equal(await p.text('edit-1'), '1 clic');
  assert.equal(await p.focused(), 'edit-1');
});

scene('a step has its own type and speed', { library: sequence([click()]) }, async (p) => {
  await p.click('steps');
  await p.click('edit-1');
  await p.click('edit-middle');
  assert.equal(await p.focused(), 'edit-middle');
  await p.click('timing');
  assert.equal(await p.value('edit-speed'), '10');
  await inspect(p.page, 'a step with its own speed');
  await picture(p.page, 'step-own');
  await p.write('edit-speed', '12.5');
  await p.click('ok');
  await p.until((profile) => profile.sequence.steps[0].intervalMs === 80);
  assert.equal(await p.text('edit-1'), '1 clic central12,5 clics por segundo');
  await p.click('edit-1');
  await p.click('edit-double');
  assert.equal(await p.value('edit-speed'), '1');
  await p.click('ok');
  await p.until((profile) => profile.sequence.steps[0].intervalMs === 1000);
  // A wrong number stays in the dialog.
  await p.click('edit-1');
  await p.write('edit-speed', '900');
  await p.click('ok');
  assert.equal(await p.page.locator('dialog[open]').count(), 1);
  assert.equal(await p.focused(), 'edit-speed');
});

scene(
  'steps change places and go away one at a time',
  { library: sequence([click(), { kind: 'wait', ms: 900 }, click({ repeat: 5 })]) },
  async (p) => {
    await p.click('steps');
    await p.click('down-1');
    await p.until((profile) => profile.sequence.steps[0].kind === 'wait');
    await p.page.focus('#remove-1');
    // The finger stays on the key.
    for (let i = 0; i < 4; i++) await p.page.keyboard.down('Enter');
    await p.page.keyboard.up('Enter');
    await p.until((profile) => profile.sequence.steps.length === 2);
    await p.page.waitForTimeout(150);
    assert.equal((await p.profile()).sequence.steps.length, 2);
    assert.equal(await p.focused(), 'edit-1');
  },
);

scene(
  'a click without a target asks for one first',
  { library: sequence([], (profile) => (profile.targets = [])) },
  async (p) => {
    await p.click('add-steps');
    // Given up: nothing is there to ask about.
    await p.click('add-click');
    await p.page.waitForTimeout(100);
    assert.deepEqual(
      (await p.asked()).map(([command]) => command),
      ['pick'],
    );
    assert.equal(await p.page.locator('dialog[open]').count(), 0);
    await p.rust((place) => window.fake.places.push(place), cookie());
    await p.click('add-click');
    await p.page.waitForSelector('dialog[open]');
    await p.click('ok');
    await p.until((profile) => profile.sequence.steps.length === 1);
    const { targets, sequence } = await p.profile();
    assert.equal(sequence.steps[0].targetId, targets[0].id);
  },
);

scene('a step can go to a new place', { library: sequence([click()]) }, async (p) => {
  const place = { ...cookie(), program: 'notepad.exe', control: null };
  await p.click('steps');
  await p.click('edit-1');
  await p.write('repeat-step', '4');
  const shown = () =>
    p.page.evaluate(() => {
      const list = document.querySelector('dialog[open] #step-target');
      const number = document.querySelector('dialog[open] #repeat-step');
      return [list?.selectedOptions[0].textContent, number?.value];
    });
  // Given up: the step is still there as it was left.
  await p.choose('step-target', 'new');
  await p.page.waitForFunction(() => window.fake.asked.some(([command]) => command === 'pick'));
  await p.page.waitForSelector('dialog[open] #ok:enabled');
  assert.deepEqual(await shown(), ['Un botón de Google Chrome', '4']);
  // The new place belongs to the step. Without the step it is gone too.
  const elsewhere = async () => {
    await p.rust((place) => window.fake.places.push(place), place);
    await p.choose('step-target', 'new');
    await p.page.waitForFunction(() =>
      /notepad/.test(
        document.querySelector('dialog[open] #step-target')?.selectedOptions[0].textContent,
      ),
    );
    assert.deepEqual(await shown(), ['Un punto de notepad (2)', '4']);
  };
  await elsewhere();
  await p.click('cancel');
  await p.click('edit-1');
  await p.write('repeat-step', '4');
  await elsewhere();
  assert.equal((await p.profile()).targets.length, 1);
  await p.click('ok');
  await p.until(({ targets, sequence }) => sequence.steps[0].targetId === targets[1].id);
  assert.equal(await p.text('edit-1'), '4 clicsUn punto de notepad (2)');
});

scene('a sequence has its own number of rounds', { library: sequence([click()]) }, async (p) => {
  assert.equal(await p.text('limit'), '1 vuelta');
  await p.click('limit');
  assert.equal(await p.chosen('limit'), 'times');
  await p.write('limit-value', '5');
  await p.until((profile) => profile.sequence.loops === 5);
  await inspect(p.page, 'rounds');
  await p.click('limit-infinite');
  await p.until((profile) => profile.sequence.loops === 0);
  await p.click('ok');
  assert.equal(await p.text('limit'), 'Sin límite');
  // The limit of the simple clicks is another one.
  assert.deepEqual((await p.profile()).limit, { kind: 'infinite' });
});

scene(
  'a run says at which step it is',
  { library: sequence([click(), { kind: 'wait', ms: 900 }], (p) => (p.sequence.loops = 3)) },
  async (p) => {
    await p.click('primary');
    await p.page.waitForSelector('#stop');
    const lit = () => p.page.locator('.bead.now').allTextContents();
    assert.deepEqual(await lit(), ['×1']);
    const at = { actionIndex: 1, actionCount: 2, progress: 0.5, actions: 2 };
    await p.rust((at) => window.fake.now('running', undefined, at), at);
    await p.says('stat-actions', '2');
    assert.deepEqual([await lit(), await p.name('strip')], [['0,9 s'], 'paso 2 de 2']);
    assert.equal(await p.page.getAttribute('#progress', 'aria-valuenow'), '50');
    await p.click('statistics');
    assert.match(await p.page.locator('dl').textContent(), /Vueltas0$/);
  },
);

scene('of many steps the one that runs is in sight', { library: longest(9) }, async (p) => {
  const beads = () => p.page.locator('.strip .bead').allTextContents();
  assert.deepEqual(await beads(), ['×1', '1,5 s', '×3', '+6']);
  await p.phase('running', undefined, { actionIndex: 4, actionCount: 9 });
  assert.deepEqual(await beads(), ['1,5 s', '×5', '1,5 s', '×7']);
  assert.deepEqual(await p.page.locator('.bead.now').allTextContents(), ['×5']);
  await picture(p.page, 'sequence-long');
  await p.phase('running', undefined, { actionIndex: 8, actionCount: 9 });
  assert.deepEqual(await p.page.locator('.bead.now').allTextContents(), ['×9']);
});

function longest(length) {
  return sequence(
    Array.from({ length }, (_, i) =>
      i % 2 ? { kind: 'wait', ms: 1500 } : click({ repeat: i + 1 }),
    ),
  );
}
scene('two thousand steps can be used', { library: longest(2000) }, async (p) => {
  await p.click('steps');
  assert.equal(await p.enabled('add-click'), false);
  // The last one is as near as the first one.
  await p.page.focus('#add-wait, #back');
  await p.page.locator('.body').evaluate((area) => area.scrollTo(0, area.scrollHeight));
  assert.equal(await p.text('edit-2000'), 'Esperar 1,5 segundos');
  await p.click('edit-2000');
  await p.write('wait', '2');
  const took = await p.page.evaluate(async () => {
    const start = performance.now();
    document.querySelector('#ok').click();
    await new Promise((done) => window.requestAnimationFrame(() => setTimeout(done)));
    return performance.now() - start;
  });
  await p.until((profile) => profile.sequence.steps[1999].ms === 2000);
  assert.equal(await p.focused(), 'edit-2000');
  const { y } = await p.box('edit-2000');
  assert.ok(y > 50 && y < 528, `it is at ${y}`);
  console.log(`        2000 steps are drawn again in ${Math.round(took)} ms`);
});

for (const language of ['en', 'es', 'ca'])
  for (const theme of ['light', 'dark'])
    scene(
      `a sequence looks right in ${language} and ${theme}`,
      {
        library: sequence([click({ repeat: 12 }), { kind: 'wait', ms: 1500 }], (profile, all) => {
          Object.assign(all, { language, theme });
          profile.sequence.loops = 3;
          for (let i = 0; i < 9; i++) profile.sequence.steps.push(click());
        }),
      },
      async (p) => {
        await picture(p.page, `sequence-${language}-${theme}`);
        await inspect(p.page, 'sequence');
        await p.click('steps');
        await p.page.hover('#edit-1');
        await picture(p.page, `steps-${language}-${theme}`);
        await inspect(p.page, 'steps');
        await p.click('edit-1');
        await picture(p.page, `step-${language}-${theme}`);
        await inspect(p.page, 'step');
        await p.page.keyboard.press('Escape');
        await p.click('back');
        await p.phase('waiting', 'edge', {
          ...{ progress: 0.4, actions: 1284, actionIndex: 2, actionCount: 11 },
        });
        await picture(p.page, `sequence-waiting-${language}-${theme}`);
        await inspect(p.page, 'running');
      },
    );
