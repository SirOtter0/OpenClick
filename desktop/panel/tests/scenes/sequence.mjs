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
  await p.choose('button', 'sequence');
  await p.until((profile) => profile.mode === 'sequence');
  assert.deepEqual(await p.sentence(), ['Hacer una secuencia', 'de', '1 vez']);
  assert.deepEqual([await p.count('primary'), await p.text('line')], [0, es('steps.help')]);
  await p.click('add-steps');
  assert.equal(await p.title(), 'Pasos');
  await p.click('add-click');
  assert.equal(await heading(p), 'Añadir un clic');
  assert.deepEqual(await p.sentence('dialog'), [
    ...['Hacer clic', 'en un botón de Google Chrome', '1 vez', 'a la velocidad del perfil'],
  ]);
  await p.write('repeat-step', '3');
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
    ['3 clicsUn botón de Google Chrome', 'Esperar 1,5 segundos'],
  );
  await p.click('back');
  assert.deepEqual(await p.sentence(), ['Hacer una secuencia', 'de 2 pasos', '1 vez']);
  assert.deepEqual([await p.enabled('primary'), await p.count('try')], [true, 0]);
  await p.click('steps');
  assert.equal(await p.title(), 'Pasos');
  await p.click('back');
  // The way back to simple clicks is the same.
  await p.choose('button', 'right');
  await p.until(({ mode, button }) => mode === 'click' && button === 'right');
  assert.equal((await p.sentence())[0], 'Hacer clic derecho');
});

scene('a step that is given up changes nothing', { library: sequence([click()]) }, async (p) => {
  await p.click('steps');
  await p.asked();
  await p.click('edit-1');
  assert.equal(await heading(p), 'Paso 1');
  await p.write('repeat-step', '7');
  await p.choose('edit-button', 'right');
  await p.page.keyboard.press('Escape');
  await closed(p);
  assert.deepEqual(await p.asked(), []);
  assert.equal(await p.text('edit-1'), '1 clicUn botón de Google Chrome');
  assert.equal(await p.focused(), 'edit-1');
});

scene('a step has its own type and speed', { library: sequence([click()]) }, async (p) => {
  await p.click('steps');
  await p.click('edit-1');
  await p.choose('edit-button', 'middle');
  await p.choose('timing', 'custom');
  assert.equal((await p.sentence('dialog'))[3], '10 veces por segundo');
  await p.write('edit-speed', '12.5');
  await p.click('ok');
  await p.until((profile) => profile.sequence.steps[0].intervalMs === 80);
  assert.equal(
    await p.text('edit-1'),
    '1 clic centralUn punto de Google Chrome, 12,5 veces por segundo',
  );
  await p.click('edit-1');
  await p.choose('edit-button', 'double');
  assert.equal((await p.sentence('dialog'))[3], '1 vez por segundo');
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
    assert.equal((await p.sentence('dialog'))[1], 'en un botón de Google Chrome');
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
  // Given up: the step is still there as it was left.
  await p.choose('step-target', 'new');
  await p.page.waitForSelector('dialog[open] #ok:enabled');
  await p.says('repeat-step', '');
  assert.deepEqual((await p.sentence('dialog')).slice(1, 3), [
    'en un botón de Google Chrome',
    '4 veces',
  ]);
  // The new place belongs to the step. Without the step it is gone too.
  const elsewhere = async () => {
    await p.rust((place) => window.fake.places.push(place), place);
    await p.choose('step-target', 'new');
    await p.page.waitForFunction(() =>
      /notepad/.test(document.querySelector('dialog[open]')?.textContent),
    );
    assert.deepEqual((await p.sentence('dialog')).slice(1, 3), [
      'en un punto de notepad (2)',
      '4 veces',
    ]);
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
  assert.equal(await p.count('limit'), 0);
  assert.equal((await p.sentence())[2], '1 vez');
  await p.write('loop-count', '5');
  await p.until((profile) => profile.sequence.loops === 5);
  assert.equal((await p.sentence())[2], '5 veces');
  await p.choose('loops', 'infinite');
  await p.until((profile) => profile.sequence.loops === 0);
  assert.equal((await p.sentence())[2], 'hasta que la detengas');
  await p.click('primary');
  await p.page.waitForSelector('#stop');
  assert.equal(await p.enabled('loops'), false);
});

scene(
  'a run says at which step it is',
  { library: sequence([click(), { kind: 'wait', ms: 900 }], (p) => (p.sequence.loops = 3)) },
  async (p) => {
    await p.click('primary');
    await p.page.waitForSelector('#stop');
    const at = { actionIndex: 1, actionCount: 2, progress: 0.5, actions: 2 };
    await p.rust((at) => window.fake.now('running', undefined, at), at);
    await p.says('stat-actions', '2');
    assert.deepEqual(await p.sentence(), ['Hacer una secuencia', 'paso 2 de 2', '3 veces']);
    assert.equal(await p.page.locator('#progress').evaluate((bar) => bar.value), 0.5);
    await p.click('statistics');
    assert.match(await p.page.locator('dl').textContent(), /Vueltas0$/);
  },
);

const longest = () =>
  sequence(
    Array.from({ length: 2000 }, (_, i) =>
      i % 2 ? { kind: 'wait', ms: 1500 } : click({ repeat: i + 1 }),
    ),
  );
scene('two thousand steps can be used', { library: longest() }, async (p) => {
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
