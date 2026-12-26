// Clicks and waits one after another.
import assert from 'node:assert/strict';
import { COOKIE, inspect, library, picture, scene } from '../stage.mjs';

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
const tab = (p) => p.page.click('.tabs button:nth-child(2)');

scene('a sequence from nothing', {}, async (p) => {
  await tab(p);
  await p.until((profile) => profile.mode === 'sequence');
  assert.match(await p.page.locator('.steps').textContent(), /Secuencia vacía/);
  assert.equal(await p.enabled('primary'), false);
  await p.click('add-click');
  assert.equal(await p.page.locator('dialog h2').textContent(), 'Añadir clic');
  assert.match(await p.page.locator('#step-target').textContent(), /1 · Google Chrome · Botón/);
  await p.page.fill('#repeat-step', '3');
  await p.page.keyboard.press('Enter');
  await p.until((profile) => profile.sequence.steps.length === 1);
  assert.equal(await p.focused(), 'add-click');
  await p.click('add-wait');
  assert.equal(await p.page.inputValue('#wait'), '500');
  await p.page.fill('#wait', '1500');
  await p.page.click('dialog button[type=submit]');
  await p.until((profile) => profile.sequence.steps.length === 2);
  const { sequence } = await p.profile();
  assert.deepEqual(sequence, {
    steps: [click({ repeat: 3 }), { kind: 'wait', ms: 1500 }],
    loops: 1,
  });
  assert.match(await p.text('edit-1'), /Izquierdo · 1×3 {2}· {2}100 ms/);
  assert.match(await p.text('edit-2'), /Espera1500 ms/);
  assert.equal(await p.enabled('primary'), true);
  assert.deepEqual([await p.count('try'), await p.enabled('stop')], [0, false]);
});

scene('a step that is given up changes nothing', { library: sequence([click()]) }, async (p) => {
  await p.asked();
  await p.click('edit-1');
  await p.page.fill('#repeat-step', '7');
  await p.page.selectOption('#edit-button', 'right');
  await p.page.keyboard.press('Escape');
  await p.page.waitForSelector('dialog:not([open])', { state: 'attached' });
  assert.deepEqual(await p.asked(), []);
  assert.match(await p.text('edit-1'), /Izquierdo · 1×1/);
  assert.equal(await p.focused(), 'edit-1');
});

scene('a step has its own type and speed', { library: sequence([click()]) }, async (p) => {
  await p.click('edit-1');
  assert.equal(await p.page.locator('dialog h2').textContent(), 'Editar paso 1');
  await p.page.selectOption('#edit-button', 'middle');
  await p.page.selectOption('#timing', 'custom');
  await p.page.fill('#edit-ms', '80');
  await p.page.click('dialog button[type=submit]');
  await p.until((profile) => profile.sequence.steps[0].intervalMs === 80);
  assert.match(await p.text('edit-1'), /Central · 1×1 {2}· {2}80 ms/);
  await p.click('edit-1');
  await p.page.selectOption('#edit-button', 'double');
  await p.page.click('dialog button[type=submit]');
  await p.until((profile) => profile.sequence.steps[0].intervalMs === 700);
});

scene(
  'steps change places and go away one at a time',
  { library: sequence([click(), { kind: 'wait', ms: 900 }, click({ repeat: 5 })]) },
  async (p) => {
    await p.click('down-1');
    await p.until((profile) => profile.sequence.steps[0].kind === 'wait');
    await p.page.focus('button[title="Eliminar 1"]');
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
  'a click needs a target',
  { library: sequence([], (profile) => (profile.targets = [])) },
  async (p) => {
    await p.click('add-click');
    assert.equal(await p.title(), 'Objetivos');
    await p.page.click('header button');
    assert.equal(await p.focused(), 'add-click');
  },
);

scene('a sequence has its own number of loops', { library: sequence([click()]) }, async (p) => {
  assert.equal(await p.count('limit'), 0);
  await p.page.selectOption('#loops', 'times');
  await p.page.fill('#loop-count', '5');
  await p.until((profile) => profile.sequence.loops === 5);
  await p.page.selectOption('#loops', 'infinite');
  await p.until((profile) => profile.sequence.loops === 0);
  await p.click('primary');
  await p.page.waitForSelector('#stop:enabled');
  assert.equal(await p.enabled('loops'), false);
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
        await p.click('edit-1');
        await picture(p.page, `step-${language}-${theme}`);
        await inspect(p.page, 'step');
        await p.page.keyboard.press('Escape');
        await p.phase('waiting', 'edge', { progress: 0.4, actions: 1284 });
        await inspect(p.page, 'running');
      },
    );
