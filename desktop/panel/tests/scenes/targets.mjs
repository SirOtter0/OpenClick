// The list of targets, and the screen of one of them.
import assert from 'node:assert/strict';
import { COOKIE, cookie, es, inspect, library, picture, scene } from '../stage.mjs';

const SECOND = '0000000000000000000000a2';
const notepad = () => ({
  program: 'notepad.exe',
  window: { kind: 'Notepad', inner: 'RichEditD2DPT', width: 900, height: 600, dpi: 96 },
  point: { x: 40, y: 60 },
  control: null,
});
const two = (change = () => {}) =>
  library((profile, all) => {
    const target = { id: SECOND, place: notepad(), way: 'auto', button: null, intervalMs: null };
    profile.targets.push(target);
    change(profile, all);
  });

scene('a second target runs after the first one', {}, async (p) => {
  await p.click('targets');
  assert.equal(await p.title(), 'Objetivos');
  await p.rust((place) => window.fake.places.push(place), notepad());
  await p.click('add-target');
  await p.until((profile) => profile.targets.length === 2);
  const [[pick, asked]] = await p.asked();
  assert.deepEqual([pick, asked.button, asked.way], ['pick', 'left', 'auto']);
  assert.notEqual(asked.id, COOKIE);
  assert.match(await p.text('edit-1'), /1Google Chrome · BotónIzquierdo · 100 ms/);
  assert.match(await p.text('edit-2'), /2notepad · 40, 60Izquierdo · 100 ms/);
  assert.equal(await p.focused(), 'add-target');
  await p.page.click('header button');
  assert.equal(await p.focused(), 'targets');
  assert.match(await p.text('target'), /Google Chrome · Botón\+1/);
  // Only one target can be tried from here.
  assert.deepEqual([await p.count('try'), await p.enabled('stop')], [0, false]);
  assert.equal(await p.enabled('primary'), true);
  // The strictest advice counts.
  assert.equal(await p.text('line'), es('advice.point'));
});

scene('targets change places', { library: two() }, async (p) => {
  await p.click('targets');
  assert.equal(await p.enabled('up-1'), false);
  await p.click('down-1');
  await p.until((profile, id) => profile.targets[0].id === id, SECOND);
  assert.match(await p.text('edit-2'), /Google Chrome/);
  assert.equal(await p.focused(), 'edit-2');
});

scene('a target with its own type and speed', { library: two() }, async (p) => {
  await p.click('targets');
  await p.click('edit-2');
  assert.equal(await p.title(), 'Editar objetivo 2');
  assert.match(await p.text('place'), /notepad · 40, 60/);
  await p.page.focus('#edit-button');
  await p.page.selectOption('#edit-button', 'right');
  await p.until((profile) => profile.targets[1].button === 'right');
  assert.equal(await p.focused(), 'edit-button');
  assert.equal(await p.page.locator('#edit-ms').isVisible(), false);
  await p.page.selectOption('#timing', 'custom');
  await p.until((profile) => profile.targets[1].intervalMs === 100);
  await p.page.fill('#edit-ms', '250');
  await p.until((profile) => profile.targets[1].intervalMs === 250);
  assert.equal(await p.focused(), 'edit-ms');
  // What cannot be is not kept.
  await p.page.fill('#edit-ms', '0');
  assert.equal(await p.page.getAttribute('#edit-ms', 'aria-invalid'), 'true');
  await p.page.click('header button');
  assert.match(await p.text('edit-2'), /Derecho · 250 ms/);
  assert.equal(await p.focused(), 'edit-2');
  assert.equal((await p.profile()).targets[1].intervalMs, 250);
  await p.click('edit-2');
  await p.page.selectOption('#timing', 'standard');
  await p.until((profile) => profile.targets[1].intervalMs === null);
});

scene('double clicks of one target are slower', { library: two() }, async (p) => {
  await p.click('targets');
  await p.click('edit-1');
  await p.page.selectOption('#edit-button', 'double');
  await p.until((profile) => profile.targets[0].intervalMs === 700);
  assert.equal(await p.page.inputValue('#edit-ms'), '700');
  // The person may still want them faster.
  await p.page.fill('#edit-ms', '300');
  await p.until((profile) => profile.targets[0].intervalMs === 300);
});

scene('the way by hand changes the advice', {}, async (p) => {
  await p.click('targets');
  await p.click('edit-1');
  assert.equal(await p.text('line'), es('advice.free'));
  await p.page.selectOption('#way', 'point');
  await p.says('line', es('advice.part'));
  assert.match(await p.text('place'), /Google Chrome · 212, 431/);
  await p.page.selectOption('#way', 'press');
  await p.says('line', es('advice.free'));
  assert.equal((await p.profile()).targets[0].way, 'press');
  // Only the left button can press a control.
  await p.page.selectOption('#edit-button', 'middle');
  await p.says('line', es('advice.part'));
  assert.equal(await p.count('way'), 0);
});

scene('a point has no other way', { library: two() }, async (p) => {
  await p.click('targets');
  await p.click('edit-2');
  assert.equal(await p.count('way'), 0);
  await p.click('try');
  await p.says('line', es('try.sent') + ' ' + es('try.nothing'));
  assert.deepEqual(await p.asked(), [['attempt', { id: SECOND }]]);
});

scene('each target can be tried', { library: two() }, async (p) => {
  await p.click('targets');
  await p.click('edit-1');
  await p.click('try');
  await p.says('line', es('try.sent') + ' ' + es('try.another'));
  await p.click('another');
  await p.until((profile) => profile.targets[0].way === 'point');
  await p.says('line', es('try.sent') + ' ' + es('try.nothing'));
  assert.equal(await p.page.inputValue('#way'), 'point');
  // What happened to one target says nothing about the others.
  await p.page.click('header button');
  await p.click('edit-2');
  assert.equal(await p.text('line'), es('advice.point'));
});

scene('choosing again in the editor keeps the way', {}, async (p) => {
  await p.click('targets');
  await p.click('edit-1');
  await p.page.selectOption('#way', 'point');
  await p.until((profile) => profile.targets[0].way === 'point');
  await p.asked();
  await p.rust((place) => window.fake.places.push({ ...place, program: 'msedge.exe' }), cookie());
  await p.click('repick');
  await p.until((profile) => profile.targets[0].place.program === 'msedge.exe');
  const [[, asked]] = await p.asked();
  assert.deepEqual(asked, { id: COOKIE, button: 'left', way: 'point' });
  assert.equal((await p.profile()).targets[0].way, 'point');
  assert.match(await p.text('place'), /Microsoft Edge/);
  assert.equal(await p.focused(), 'repick');
});

scene(
  'deleting a target takes its steps along',
  {
    library: two((profile) => {
      const step = { kind: 'click', button: null, intervalMs: null, repeat: 1 };
      profile.sequence.steps = [
        { ...step, targetId: COOKIE },
        { kind: 'wait', ms: 500 },
        { ...step, targetId: SECOND },
      ];
    }),
  },
  async (p) => {
    await p.click('targets');
    await p.page.click('button[title="Eliminar 1"]');
    await p.page.click('dialog button:not([type=submit])');
    assert.equal((await p.profile()).targets.length, 2);
    await p.page.click('button[title="Eliminar 1"]');
    await p.page.click('dialog button[type=submit]');
    await p.until((profile) => profile.targets.length === 1);
    const { targets, sequence } = await p.profile();
    assert.equal(targets[0].id, SECOND);
    assert.deepEqual(
      sequence.steps.map((step) => step.targetId ?? step.ms),
      [500, SECOND],
    );
    assert.notEqual(await p.page.evaluate(() => document.activeElement.localName), 'body');
  },
);

scene(
  'a new target is in view among many',
  {
    library: library((profile) => {
      const [first] = profile.targets;
      profile.targets = Array.from({ length: 60 }, (_, i) => ({
        ...first,
        id: String(i).padStart(24, '0'),
      }));
    }),
  },
  async (p) => {
    await p.click('targets');
    assert.equal(await p.page.locator('.list-row').count(), 50);
    await p.rust((place) => window.fake.places.push(place), notepad());
    await p.click('add-target');
    await p.page.waitForSelector('#edit-61');
    assert.match(await p.text('edit-61'), /notepad/);
  },
);

scene('nothing changes during a run', { library: two(), report: ['running'] }, async (p) => {
  assert.equal(await p.enabled('targets'), false);
  await p.click('statistics');
  assert.equal(await p.title(), 'Estadísticas');
  await p.page.click('header .danger');
  await p.page.waitForFunction(() => window.fake.report.phase === 'ended');
});

for (const language of ['en', 'es', 'ca'])
  for (const theme of ['light', 'dark'])
    scene(
      `the targets look right in ${language} and ${theme}`,
      {
        library: two((profile, all) => {
          Object.assign(all, { language, theme });
          profile.targets[1].place.program = 'A game with a name that is far too long.exe';
          profile.targets[1].intervalMs = 1234.5;
        }),
      },
      async (p) => {
        await p.click('targets');
        await picture(p.page, `targets-${language}-${theme}`);
        await inspect(p.page, 'targets');
        await p.click('edit-1');
        await p.click('try');
        await p.page.waitForSelector('#another');
        await picture(p.page, `target-${language}-${theme}`);
        await inspect(p.page, 'target');
        await p.page.click('header button');
        await p.click('edit-2');
        await inspect(p.page, 'point');
      },
    );
