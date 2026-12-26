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
  await p.to('targets');
  assert.equal(await p.title(), 'Objetivos');
  await p.rust((place) => window.fake.places.push(place), notepad());
  await p.click('add-target');
  await p.until((profile) => profile.targets.length === 2);
  const [[pick, asked]] = await p.asked();
  assert.deepEqual([pick, asked.button, asked.way], ['pick', 'left', 'auto']);
  assert.notEqual(asked.id, COOKIE);
  // What a target does like all the others is not worth a word.
  assert.deepEqual(
    [await p.text('edit-1'), await p.text('edit-2')],
    ['Un botón de Google Chrome', 'Un punto de notepad'],
  );
  assert.equal(await p.focused(), 'add-target');
  await p.click('back');
  assert.equal(await p.focused(), 'targets');
  await p.click('back');
  assert.equal(await p.focused(), 'settings');
  assert.equal(await p.name('target'), '2 objetivos');
  // Only one target can be tried from here. The way to all of them is there instead.
  assert.deepEqual([await p.count('try'), await p.enabled('primary')], [0, true]);
  assert.equal(await p.text('all-targets'), 'Objetivos');
  // The strictest advice counts.
  assert.equal(await p.text('line'), es('advice.point'));
  await p.click('target');
  assert.equal(await p.title(), 'Objetivos');
  await p.click('back');
  assert.equal(await p.focused(), 'target');
});

scene('targets change places', { library: two() }, async (p) => {
  await p.click('target');
  assert.deepEqual([await p.enabled('up-1'), await p.enabled('down-2')], [false, false]);
  await p.click('down-1');
  await p.until((profile, id) => profile.targets[0].id === id, SECOND);
  assert.match(await p.text('edit-2'), /Google Chrome/);
  assert.equal(await p.focused(), 'edit-2');
});

scene('a target with its own type and speed', { library: two() }, async (p) => {
  await p.click('target');
  await p.click('edit-2');
  assert.equal(await p.title(), 'Objetivo 2');
  assert.match(await p.text('repick'), /Un punto de notepad/);
  assert.equal(await p.chosen('edit'), 'left');
  await p.click('edit-right');
  await p.until((profile) => profile.targets[1].button === 'right');
  assert.equal(await p.focused(), 'edit-right');
  assert.equal(await p.count('edit-speed'), 0);
  await p.click('timing');
  await p.until((profile) => profile.targets[1].intervalMs === 100);
  assert.equal(await p.focused(), 'timing');
  await p.write('edit-speed', '4');
  await p.until((profile) => profile.targets[1].intervalMs === 250);
  assert.equal(await p.focused(), 'edit-speed');
  await p.click('more-speed');
  await p.until((profile) => profile.targets[1].intervalMs === 200);
  await inspect(p.page, 'its own speed');
  await picture(p.page, 'target-own');
  // What cannot be is not kept.
  await p.write('edit-speed', '0');
  assert.equal(await p.page.getAttribute('#edit-speed', 'aria-invalid'), 'true');
  await p.click('back');
  assert.equal(await p.text('edit-2'), 'Un punto de notepadClic derecho, 5 clics por segundo');
  assert.equal(await p.focused(), 'edit-2');
  assert.equal((await p.profile()).targets[1].intervalMs, 200);
  await p.click('edit-2');
  await p.click('timing');
  await p.until((profile) => profile.targets[1].intervalMs === null);
  // The click of the profile is not one of its own.
  await p.click('edit-left');
  await p.until((profile) => profile.targets[1].button === null);
});

scene('double clicks of one target are slower', { library: two() }, async (p) => {
  await p.click('target');
  await p.click('edit-1');
  await p.click('edit-double');
  await p.until((profile) => profile.targets[0].intervalMs === 1000);
  assert.equal(await p.value('edit-speed'), '1');
  // The person may still want them faster.
  await p.write('edit-speed', '3');
  await p.until((profile) => Math.round(profile.targets[0].intervalMs) === 333);
});

scene('targets of the same kind can be told apart', { library: twins() }, async (p) => {
  await p.click('target');
  assert.deepEqual(
    [await p.text('edit-1'), await p.text('edit-2'), await p.text('edit-3')],
    [
      'Un botón de Google Chromeen 212, 431',
      'Un punto de notepad',
      'Un botón de Google Chrome5 clics por segundo, en 9, 8',
    ],
  );
});

scene('the way by hand changes the advice', {}, async (p) => {
  await p.to('targets');
  await p.click('edit-1');
  assert.equal(await p.text('line'), es('advice.free'));
  assert.equal(await p.value('way'), 'auto');
  await p.choose('way', 'point');
  await p.says('line', es('advice.part'));
  assert.match(await p.text('repick'), /Un punto de Google Chrome/);
  await p.choose('way', 'press');
  await p.says('line', es('advice.free'));
  assert.equal((await p.profile()).targets[0].way, 'press');
  // Only the left button can press a control.
  await p.click('edit-middle');
  await p.says('line', es('advice.part'));
  assert.equal(await p.count('way'), 0);
});

scene('a point has no other way', { library: two() }, async (p) => {
  await p.click('target');
  await p.click('edit-2');
  assert.equal(await p.count('way'), 0);
  await p.click('try');
  await p.says('line', es('try.count'));
  assert.equal(await p.name('another'), es('try.nothing'));
  assert.deepEqual(await p.asked(), [['attempt', { id: SECOND }]]);
});

scene('each target can be tried', { library: two() }, async (p) => {
  await p.click('target');
  await p.click('edit-1');
  await p.click('try');
  await p.says('line', es('try.count'));
  await p.click('another');
  await p.until((profile) => profile.targets[0].way === 'point');
  await p.page.waitForFunction(
    (name) => document.getElementById('another')?.getAttribute('aria-label') === name,
    es('try.nothing'),
  );
  assert.equal(await p.value('way'), 'point');
  // What happened to one target says nothing about the others.
  await p.click('back');
  await p.click('edit-2');
  assert.equal(await p.text('line'), es('advice.point'));
});

scene('choosing again in the editor keeps the way', {}, async (p) => {
  await p.to('targets');
  await p.click('edit-1');
  await p.choose('way', 'point');
  await p.until((profile) => profile.targets[0].way === 'point');
  await p.asked();
  await p.rust((place) => window.fake.places.push({ ...place, program: 'msedge.exe' }), cookie());
  await p.click('repick');
  await p.until((profile) => profile.targets[0].place.program === 'msedge.exe');
  const [[, asked]] = await p.asked();
  assert.deepEqual(asked, { id: COOKIE, button: 'left', way: 'point' });
  assert.equal((await p.profile()).targets[0].way, 'point');
  assert.match(await p.text('repick'), /Microsoft Edge/);
  assert.equal(await p.focused(), 'repick');
});

const withSteps = () =>
  two((profile) => {
    const step = { kind: 'click', button: null, intervalMs: null, repeat: 1 };
    profile.sequence.steps = [
      { ...step, targetId: COOKIE },
      { kind: 'wait', ms: 500 },
      { ...step, targetId: SECOND },
    ];
  });
scene('deleting a target takes its steps along', { library: withSteps() }, async (p) => {
  await p.click('target');
  await p.click('remove-1');
  assert.equal(await p.focused(), 'cancel');
  await p.click('cancel');
  assert.equal((await p.profile()).targets.length, 2);
  await p.click('remove-1');
  // The question says it all.
  assert.deepEqual(await p.dialog(), ['¿Eliminar el objetivo y sus pasos de clic?']);
  await inspect(p.page, 'delete');
  await picture(p.page, 'delete');
  await p.click('ok');
  await p.until((profile) => profile.targets.length === 1);
  const { targets, sequence } = await p.profile();
  assert.equal(targets[0].id, SECOND);
  assert.deepEqual(
    sequence.steps.map((step) => step.targetId ?? step.ms),
    [500, SECOND],
  );
  assert.notEqual(await p.page.evaluate(() => document.activeElement.localName), 'body');
});
scene('a target can be deleted from its own screen', { library: withSteps() }, async (p) => {
  await p.click('target');
  await p.click('edit-2');
  await p.click('remove');
  await p.click('ok');
  await p.until((profile) => profile.targets.length === 1);
  assert.equal(await p.title(), 'Objetivos');
  assert.equal((await p.profile()).targets[0].id, COOKIE);
});

const many = () =>
  library((profile) => {
    const [first] = profile.targets;
    profile.targets = Array.from({ length: 60 }, (_, i) => ({
      ...first,
      id: String(i).padStart(24, '0'),
    }));
  });
scene('a new target is in view among many', { library: many() }, async (p) => {
  await p.click('target');
  await p.rust((place) => window.fake.places.push(place), notepad());
  await p.click('add-target');
  await p.page.waitForSelector('#edit-61');
  assert.match(await p.text('edit-61'), /notepad/);
  await p.page.waitForFunction(() => {
    const { top, bottom } = document.getElementById('edit-61').getBoundingClientRect();
    return top >= 50 && bottom <= document.querySelector('footer').getBoundingClientRect().top + 1;
  });
});

scene('nothing changes during a run', { library: two(), report: ['running'] }, async (p) => {
  assert.equal(await p.enabled('target'), false);
  await p.to('targets');
  assert.deepEqual([await p.enabled('edit-1'), await p.count('add-target')], [false, 0]);
  assert.equal(await p.face(), 'run');
  await inspect(p.page, 'targets in a run');
  await picture(p.page, 'targets-running');
  await p.click('stop');
  await p.page.waitForFunction(() => window.fake.report.phase === 'ended');
  await p.page.waitForSelector('#add-target');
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
        await picture(p.page, `several-${language}-${theme}`);
        await inspect(p.page, 'several');
        await p.click('target');
        await p.page.hover('#edit-1');
        await picture(p.page, `targets-${language}-${theme}`);
        await inspect(p.page, 'targets');
        await p.click('edit-1');
        await p.click('try');
        await p.page.waitForSelector('#another');
        await picture(p.page, `target-${language}-${theme}`);
        await inspect(p.page, 'target');
        await p.click('back');
        await p.click('edit-2');
        await inspect(p.page, 'point');
      },
    );

function twins() {
  return two((profile) => {
    const [first] = profile.targets;
    const twin = structuredClone(first);
    Object.assign(twin, { id: 'c'.repeat(24), intervalMs: 200 });
    twin.place.point = { x: 9, y: 8 };
    profile.targets.push(twin);
  });
}
