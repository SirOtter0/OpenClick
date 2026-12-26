// Clicks where the pointer is, turned on and off with the keyboard.
import assert from 'node:assert/strict';
import { bare, cookie, es, inspect, library, picture, scene } from '../stage.mjs';

const pointer = (change = () => {}) =>
  library((profile, all) => {
    profile.at = 'pointer';
    change(profile, all);
  });
const first = (change = () => {}) =>
  library((profile, all) => {
    profile.targets = [];
    change(profile, all);
  });
const KEYS = 'Ctrl + Alt + F7';
const click = { kind: 'click', targetId: null, button: null, intervalMs: null, repeat: 1 };

scene('the pointer needs no target', { library: first() }, async (p) => {
  assert.equal(await p.chosen('at'), 'targets');
  await p.click('at-pointer');
  await p.until((profile) => profile.at === 'pointer');
  assert.deepEqual([await p.chosen('at'), await p.focused()], ['pointer', 'at-pointer']);
  // There is nothing to choose any more, and there is no single click to try.
  for (const id of ['pick', 'target', 'try']) assert.equal(await p.count(id), 0, id);
  assert.deepEqual([await p.text('primary'), await p.text('shortcut')], ['Iniciar', 'Atajo']);
  // The keys are there to be seen, and to be heard.
  assert.deepEqual(await p.page.locator('#line kbd').allTextContents(), ['Ctrl', 'Alt', 'F7']);
  assert.match(await p.text('line'), /activa y desactiva$/);
  assert.equal(await p.text('voice'), `Inactivo. ${KEYS} activa y desactiva`);
  await p.click('primary');
  await p.page.waitForSelector('#stop');
  assert.match(await p.text('line'), /lo desactiva$/);
});

scene('the target waits for the other mode', {}, async (p) => {
  await p.click('at-pointer');
  await p.until((profile) => profile.at === 'pointer' && profile.targets.length === 1);
  assert.equal(await p.count('target'), 0);
  await p.click('at-targets');
  await p.until((profile) => profile.at === 'targets');
  assert.match(await p.name('target'), /Google Chrome/);
  assert.equal(await p.text('line'), es('advice.free'));
});

scene(
  'the pointer does what the profile says',
  {
    library: pointer(({ targets: [target] }) =>
      Object.assign(target, { button: 'right', intervalMs: 250 }),
    ),
  },
  async (p) => {
    assert.deepEqual(
      [await p.chosen('button'), await p.name('rate')],
      ['left', '10 clics por segundo'],
    );
    await p.click('button-middle');
    await p.click('faster');
    await p.until(({ button, intervalMs }) => button === 'middle' && intervalMs === 1000 / 12);
    // What the target has of its own is still there.
    const [{ button, intervalMs }] = (await p.profile()).targets;
    assert.deepEqual([button, intervalMs], ['right', 250]);
  },
);

scene('the shortcut can be changed right there', { library: pointer() }, async (p) => {
  await p.click('shortcut');
  assert.deepEqual(await p.dialog(), [es('toggle.pointer'), es('keys.press')]);
  assert.equal(await p.focused(), 'new-keys');
  await p.page.keyboard.press('Control+Shift+F9');
  await p.page.keyboard.press('Enter');
  await p.page.waitForFunction(() => window.fake.library.keys.toggle === 'Control+Shift+F9');
  await p.page.waitForFunction(() => /F9/.test(document.getElementById('line').textContent));
  assert.equal(await p.focused(), 'shortcut');
});

for (const [name, change, taken] of [
  ['none', (_, all) => (all.keys.toggle = null), []],
  ['keys of another program', undefined, ['toggle']],
])
  scene(`without a shortcut: ${name}`, { library: pointer(change), taken }, async (p) => {
    assert.equal(await p.text('line'), es('pointer.help'));
    await inspect(p.page, name);
    await p.click('primary');
    await p.page.waitForSelector('#stop');
    // The mouse is busy, so the way out is always there.
    assert.match(await p.text('line'), /^Ctrl Mayús F8 lo desactiva$/);
  });

scene('on the way to the game', { library: pointer() }, async (p) => {
  await p.phase('waiting', 'away');
  // This is not a problem, so the panel stays blue.
  assert.deepEqual([await p.state(), await p.face()], ['En espera', 'run']);
  assert.equal(await p.text('line'), bare('wait.away'));
  assert.equal(await p.text('voice'), es('wait.away'));
  await inspect(p.page, 'away');
  await picture(p.page, 'pointer-away');
  await p.phase('waiting', 'administrator');
  assert.deepEqual([await p.face(), await p.text('line')], ['wait', bare('wait.administrator')]);
  await inspect(p.page, 'administrator');
  await picture(p.page, 'pointer-administrator');
  await p.phase('paused', 'locked');
  assert.equal(await p.text('line'), bare('pause.locked'));
  await inspect(p.page, 'locked');
  await p.click('primary');
  await p.click('primary');
  await p.says('primary', 'Reanudar');
  assert.match(await p.text('line'), /lo reanuda$/);
});

scene('a sequence at the pointer', { library: first() }, async (p) => {
  await p.click('at-pointer');
  await p.click('mode-sequence');
  assert.equal(await p.text('line'), es('steps.help'));
  // The place can still be changed.
  assert.equal(await p.chosen('at'), 'pointer');
  await p.click('add-steps');
  await p.click('add-click');
  // No target is asked for, and none can be chosen.
  await p.page.waitForSelector('dialog[open]');
  assert.equal(await p.count('step-target'), 0);
  await inspect(p.page, 'a step at the pointer');
  await p.click('ok');
  await p.until(({ sequence }) => sequence.steps.length === 1);
  assert.deepEqual((await p.profile()).sequence.steps, [click]);
  assert.equal(await p.text('edit-1'), '1 clic');
  await p.click('back');
  assert.equal(await p.enabled('primary'), true);
  await picture(p.page, 'pointer-sequence');
  // On a fixed place they need one.
  await p.click('at-targets');
  await p.page.waitForSelector('#pick');
  await p.rust((place) => window.fake.places.push(place), cookie());
  await p.click('pick');
  await p.page.waitForSelector('#primary');
  const { targets, sequence } = await p.profile();
  assert.equal(sequence.steps[0].targetId, targets[0].id);
});

scene(
  'the steps stay when the target of another mode goes',
  {
    library: pointer((profile) => {
      const [{ id }] = profile.targets;
      profile.mode = 'sequence';
      profile.sequence.steps = [{ ...click, targetId: id }];
    }),
  },
  async (p) => {
    await p.to('targets');
    await p.click('remove-1');
    assert.deepEqual(await p.dialog(), [es('target.remove')]);
    await p.click('ok');
    await p.until((profile) => !profile.targets.length);
    assert.deepEqual((await p.profile()).sequence.steps, [click]);
  },
);

scene('the profile of the shared file', { library: shared() }, async (p) => {
  assert.deepEqual([await p.chosen('mode'), await p.chosen('at')], ['sequence', 'pointer']);
  assert.equal(await p.text('limit'), '5 vueltas');
  await inspect(p.page, 'shared');
});

for (const language of ['en', 'es', 'ca'])
  for (const theme of ['light', 'dark'])
    scene(
      `the pointer looks right in ${language} and ${theme}`,
      {
        library: pointer((_, all) => {
          Object.assign(all, { language, theme });
          all.keys.toggle = 'Control+Shift+F7';
        }),
      },
      async (p) => {
        await picture(p.page, `pointer-${language}-${theme}`);
        await inspect(p.page, 'pointer');
        await p.phase('running', undefined, { actions: 1284, elapsedMs: 128400 });
        await picture(p.page, `pointer-running-${language}-${theme}`);
        await inspect(p.page, 'pointer, running');
        await p.click('settings');
        await inspect(p.page, 'pointer, settings');
      },
    );

function shared() {
  return library((_, all) => (all.active = all.profiles[2].id));
}
