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
const saved = (p, count) =>
  p.page.waitForFunction((count) => window.fake.library.profiles.length === count, count);

scene('a new profile', { library: one() }, async (p) => {
  await p.click('profiles');
  assert.equal(await p.title(), 'Perfiles');
  await p.click('new-profile');
  const name = p.page.locator('dialog input');
  // A name of nothing but spaces is none.
  await name.fill('   ');
  await p.page.click('dialog [type=submit]');
  assert.equal(await p.page.locator('dialog[open]').count(), 1);
  await name.fill('  Galletas ');
  await p.page.keyboard.press('Enter');
  await saved(p, 2);
  assert.deepEqual(await names(p), ['Default', 'Galletas']);
  const { targets, mode, intervalMs, name: active } = await p.profile();
  assert.deepEqual([active, targets, mode, intervalMs], ['Galletas', [], 'click', 100]);
  assert.equal(await named(p, 'Galletas').getAttribute('aria-pressed'), 'true');
  assert.equal(await p.focused(), 'new-profile');
  await p.page.click('header button');
  assert.match(await p.page.locator('.profile-name').textContent(), /Galletas/);
  assert.equal(await p.enabled('primary'), false);
});

scene('choosing another profile', { library: two() }, async (p) => {
  await p.click('profiles');
  assert.equal(await named(p, 'Predeterminado').getAttribute('aria-pressed'), 'true');
  await named(p, 'Mazmorra').click();
  await p.until((profile, id) => profile.id === id, OTHER);
  await p.page.click('header button');
  assert.equal(await p.enabled('primary'), false);
  assert.equal(await p.focused(), 'profiles');
});

scene('renaming a profile', { library: two() }, async (p) => {
  await p.click('profiles');
  await p.click('rename');
  // The first one has a name in every language until the person gives it another.
  assert.equal(await p.page.inputValue('dialog input'), 'Predeterminado');
  await p.page.fill('dialog input', 'Cookie Clicker');
  await p.page.click('dialog [type=submit]');
  await p.until((profile) => profile.name === 'Cookie Clicker');
  assert.equal((await p.profile()).targets.length, 1);
});

scene('a copy has targets of its own', { library: withSteps() }, async (p) => {
  await p.click('profiles');
  await p.click('duplicate');
  assert.equal(await p.page.inputValue('dialog input'), 'Predeterminado · Copia');
  await p.page.click('dialog [type=submit]');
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
  await p.click('profiles');
  await p.click('remove');
  assert.match(await p.page.locator('dialog').textContent(), /¿Eliminar este perfil/);
  await p.page.click('dialog [type=submit]');
  await saved(p, 1);
  assert.equal((await p.profile()).id, OTHER);
  // The last one stays.
  assert.equal(await p.enabled('remove'), false);
});

scene('no more than fifty profiles', { library: fifty() }, async (p) => {
  await p.click('profiles');
  assert.deepEqual(
    [await p.enabled('new-profile'), await p.enabled('duplicate'), await p.enabled('rename')],
    [false, false, true],
  );
  await inspect(p.page, 'fifty profiles');
});

scene('profiles cannot change during a run', { library: two(), report: ['running'] }, async (p) => {
  await p.click('profiles');
  assert.deepEqual(
    [await p.enabled('new-profile'), await named(p, 'Mazmorra').isEnabled()],
    [false, false],
  );
  await inspect(p.page, 'profiles in a run', ['color-contrast']);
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
      await p.click('profiles');
      await inspect(p.page, `profiles ${theme} ${language}`);
      await picture(p.page, `profiles-${theme}-${language}`);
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
