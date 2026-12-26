// Several profiles, each with its own targets.
import assert from 'node:assert/strict';
import { COOKIE, inspect, library, picture, scene } from '../stage.mjs';

const OTHER = '0000000000000000000000f2';
/** Only the first profile, which nobody has given a name. */
const one = (change = () => {}) =>
  library((profile, all) => {
    profile.name = 'Default';
    all.profiles = [profile];
    change(profile, all);
  });
const two = (change = () => {}) =>
  one((profile, all) => {
    all.profiles.push({ ...structuredClone(profile), id: OTHER, name: 'Mazmorra', targets: [] });
    change(all);
  });
const names = async (p) => (await p.saved()).profiles.map(({ name }) => name);
const named = (p, text) => p.page.locator('.profile', { hasText: text });
const pressed = (p, text) => named(p, text).getAttribute('aria-pressed');
const saved = (p, count) =>
  p.page.waitForFunction((count) => window.fake.library.profiles.length === count, count);

scene('a new profile', { library: one() }, async (p) => {
  await p.to('profiles');
  assert.equal(await p.title(), 'Perfiles');
  await p.click('new-profile');
  const name = p.page.locator('dialog input');
  // A name of nothing but spaces is none.
  await name.fill('   ');
  await p.click('ok');
  assert.equal(await p.page.locator('dialog[open]').count(), 1);
  await name.fill('  Galletas ');
  await p.page.keyboard.press('Enter');
  await saved(p, 2);
  assert.deepEqual(await names(p), ['Default', 'Galletas']);
  const { targets, mode, intervalMs, name: active } = await p.profile();
  assert.deepEqual([active, targets, mode, intervalMs], ['Galletas', [], 'click', 100]);
  assert.equal(await pressed(p, 'Galletas'), 'true');
  assert.equal(await p.focused(), 'new-profile');
  await p.click('back');
  assert.match(await p.text('profiles'), /Galletas/);
  await p.click('back');
  // Now there is something to choose at the top of the first screen.
  assert.equal(await p.value('profile'), (await p.profile()).id);
  assert.equal(await p.count('pick'), 1);
});

scene('choosing another profile', { library: two() }, async (p) => {
  await p.to('profiles');
  // Nothing here is about a click.
  assert.equal(await p.text('line'), '');
  assert.equal(await pressed(p, 'Predeterminado'), 'true');
  await named(p, 'Mazmorra').click();
  await p.until((profile, id) => profile.id === id, OTHER);
  assert.equal(await pressed(p, 'Mazmorra'), 'true');
  await p.click('back');
  assert.equal(await p.focused(), 'profiles');
  await p.click('back');
  assert.equal(await p.count('pick'), 1);
});

scene('renaming a profile', { library: two() }, async (p) => {
  await p.to('profiles');
  await p.click('rename');
  // The first one has a name in every language until the person gives it another.
  assert.equal(await p.page.inputValue('dialog input'), 'Predeterminado');
  await p.page.fill('dialog input', 'Cookie Clicker');
  await p.click('ok');
  await p.until((profile) => profile.name === 'Cookie Clicker');
  assert.equal((await p.profile()).targets.length, 1);
});

scene('a copy has targets of its own', { library: withSteps() }, async (p) => {
  await p.to('profiles');
  await p.click('duplicate');
  assert.equal(await p.page.inputValue('dialog input'), 'Predeterminado · Copia');
  await p.click('ok');
  await saved(p, 2);
  const [old, copy] = (await p.saved()).profiles;
  assert.equal((await p.profile()).id, copy.id);
  const [target] = copy.targets;
  assert.notEqual(target.id, COOKIE);
  assert.match(target.id, /^[0-9a-f]{24}$/);
  assert.deepEqual({ ...target, id: COOKIE }, old.targets[0]);
  assert.deepEqual(copy.sequence.steps, [
    { ...old.sequence.steps[0], targetId: target.id },
    old.sequence.steps[1],
  ]);
});

scene('deleting a profile', { library: two() }, async (p) => {
  await p.to('profiles');
  await p.click('remove');
  assert.deepEqual(await p.dialog(), ['¿Eliminar este perfil y sus objetivos?']);
  await p.click('ok');
  await saved(p, 1);
  assert.equal((await p.profile()).id, OTHER);
  // The last one stays.
  assert.equal(await p.count('remove'), 0);
});

scene('no more than fifty profiles', { library: fifty() }, async (p) => {
  await p.to('profiles');
  assert.deepEqual(
    [await p.enabled('new-profile'), await p.enabled('duplicate'), await p.enabled('rename')],
    [false, false, true],
  );
  // The one in use is in view, wherever it is in the list.
  await p.page.locator('.profile').last().click();
  await p.page.waitForFunction(() => /ec31$|31$/.test(window.fake.library.active));
  await p.click('back');
  await p.click('profiles');
  const { y } = await p.box('rename');
  assert.ok(y > 50 && y < 528, `it is at ${y}`);
  await inspect(p.page, 'fifty profiles');
});

scene('profiles cannot change during a run', { library: two(), report: ['running'] }, async (p) => {
  await p.to('profiles');
  assert.deepEqual(
    [await p.count('new-profile'), await p.count('rename'), await named(p, 'Mazmorra').isEnabled()],
    [0, 0, false],
  );
  await inspect(p.page, 'profiles in a run');
});

for (const [theme, language] of [
  ['light', 'es'],
  ['dark', 'ca'],
  ['light', 'en'],
])
  scene(
    `the profiles, ${theme} in ${language}`,
    { library: two((all) => Object.assign(all, { theme, language })) },
    async (p) => {
      await p.to('profiles');
      await inspect(p.page, `profiles ${theme} ${language}`);
      await picture(p.page, `profiles-${theme}-${language}`);
      await p.click('rename');
      await inspect(p.page, `name ${theme} ${language}`);
      await picture(p.page, `name-${theme}-${language}`);
    },
  );

function withSteps() {
  return one((profile) => {
    profile.sequence.steps = [
      { kind: 'click', targetId: COOKIE, button: null, intervalMs: null, repeat: 2 },
      { kind: 'wait', ms: 50 },
    ];
  });
}
function fifty() {
  return one((profile, all) => {
    while (all.profiles.length < 50) {
      const id = all.profiles.length.toString(16).padStart(24, 'e');
      all.profiles.push({ ...structuredClone(profile), id, name: `Perfil ${id.slice(-2)}` });
    }
  });
}
