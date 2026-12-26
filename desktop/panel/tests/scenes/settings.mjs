// Language, colors, the wait before the first click, the shortcuts and the help.
import assert from 'node:assert/strict';
import { es, inspect, library, picture, scene } from '../stage.mjs';

const OLD = 'Ctrl + Mayús + F8';
const said = (p) => p.page.locator('dialog [role=status]').textContent();
const until = (p, change) => p.page.waitForFunction(change);
const alert = (p) => p.page.locator('.alert:not([hidden])').textContent();

async function keysOf(p, which) {
  await p.click('settings');
  await p.click(`keys-${which}`);
  await p.page.waitForSelector('dialog[open]');
}
const closed = (p) => until(p, () => !document.querySelector('dialog[open]'));

scene('the language and the colors change at once', {}, async (p) => {
  await p.click('settings');
  assert.equal(await p.title(), 'Ajustes');
  assert.deepEqual(
    [await p.text('keys-stop'), await p.text('keys-toggle')],
    ['Detener Ctrl Mayús F8', 'Iniciar y pausar Ctrl Alt F7'],
  );
  assert.deepEqual(
    [await p.value('delay'), await p.value('language'), await p.chosen('theme')],
    ['0', 'es', 'dark'],
  );
  await p.choose('language', 'ca');
  assert.equal(await p.title(), 'Ajustos');
  await p.click('theme-light');
  assert.equal(await p.focused(), 'theme-light');
  await until(p, () => window.fake.library.theme === 'light');
  assert.equal((await p.saved()).language, 'ca');
  assert.deepEqual(
    await p.rust(() => [document.documentElement.dataset.theme, document.documentElement.lang]),
    ['light', 'ca'],
  );
});

scene('the wait before the first click', {}, async (p) => {
  await p.click('settings');
  await p.write('delay', '2.5');
  await p.until((profile) => profile.delayMs === 2500);
  await p.write('delay', '1');
  await p.until((profile) => profile.delayMs === 1000);
  await p.click('more');
  await p.until((profile) => profile.delayMs === 2000);
  for (let i = 0; i < 25; i++) await p.click('less');
  // It never goes below nothing.
  await p.until((profile) => profile.delayMs === 0);
  await p.click('more');
  await p.until((profile) => profile.delayMs === 1000);
  await p.click('back');
  assert.equal(await p.focused(), 'settings');
});

scene('Stop gets other keys', {}, async (p) => {
  await keysOf(p, 'stop');
  assert.equal(await p.focused(), 'new-keys');
  assert.equal(await p.value('new-keys'), '');
  assert.deepEqual([await p.enabled('ok'), await p.count('no-keys')], [false, 0]);
  await p.page.keyboard.press('Control+Shift+F9');
  assert.equal(await p.value('new-keys'), 'Ctrl + Mayús + F9');
  assert.equal(await said(p), es('keys.good', { keys: 'Ctrl + Mayús + F9' }));
  await p.page.keyboard.press('Enter');
  await closed(p);
  await until(p, () => window.fake.library.keys.stop === 'Control+Shift+F9');
  // The old ones do nothing while the person presses the new ones.
  assert.deepEqual(await p.asked(), [
    ['listen', { on: true }],
    ['shortcut', { which: 'stop', keys: 'Control+Shift+F9' }],
    ['listen', { on: false }],
  ]);
  await p.page.waitForFunction(() => /F9/.test(document.getElementById('keys-stop')?.textContent));
  assert.equal(await p.focused(), 'keys-stop');
  // The next change of something else does not bring the old ones back.
  await p.click('theme-light');
  await until(p, () => window.fake.library.theme === 'light');
  assert.equal((await p.saved()).keys.stop, 'Control+Shift+F9');
});

scene('keys that cannot be a shortcut', {}, async (p) => {
  await keysOf(p, 'toggle');
  assert.equal(await said(p), es('keys.press'));
  await p.page.keyboard.press('Control+KeyC');
  assert.equal(await said(p), es('keys.common'));
  // Those are for Stop.
  await p.page.keyboard.press('Control+Shift+F8');
  assert.equal(await said(p), es('keys.same'));
  assert.deepEqual([await p.value('new-keys'), await p.enabled('ok')], ['', false]);
  await p.page.keyboard.press('Alt+KeyQ');
  assert.deepEqual([await p.value('new-keys'), await p.enabled('ok')], ['Alt + Q', true]);
  // A wrong one after a good one takes it back.
  await p.page.keyboard.press('KeyQ');
  assert.deepEqual([await p.value('new-keys'), await p.enabled('ok')], ['', false]);
  await inspect(p.page, 'keys');
  await p.page.keyboard.press('Escape');
  await closed(p);
  // The dialog tells a moment later that it was closed.
  await until(p, () => window.fake.asked.some(([what, how]) => what === 'listen' && !how.on));
  assert.deepEqual(await p.asked(), [
    ['listen', { on: true }],
    ['listen', { on: false }],
  ]);
});

scene('the shortcuts work again however slow Windows is', {}, async (p) => {
  const answer = await p.hold('listen');
  await keysOf(p, 'stop');
  await p.page.keyboard.press('Escape');
  await closed(p);
  // One after the other, or the shortcuts could stay off.
  await p.page.waitForTimeout(100);
  assert.deepEqual(await p.asked(), [['listen', { on: true }]]);
  await answer();
  await until(p, () => window.fake.asked.length > 0);
  assert.deepEqual(await p.asked(), [['listen', { on: false }]]);
});

scene('start and pause can have keys, and lose them again', {}, async (p) => {
  await keysOf(p, 'toggle');
  await p.page.keyboard.press('Alt+Shift+KeyJ');
  await p.click('ok');
  await until(p, () => window.fake.library.keys.toggle === 'Alt+Shift+KeyJ');
  await until(p, () => /Alt Mayús J/.test(document.getElementById('keys-toggle')?.textContent));
  await p.click('keys-toggle');
  await p.click('no-keys');
  await closed(p);
  await until(p, () => window.fake.library.keys.toggle === null);
  await p.says('keys-toggle', 'Iniciar y pausar Elegir teclas');
});

scene('another program has the new keys', {}, async (p) => {
  await keysOf(p, 'stop');
  await p.rust(() => (window.fake.faults.shortcut = 'taken'));
  await p.page.keyboard.press('Control+Shift+F9');
  await p.click('ok');
  await p.page.waitForSelector('.alert:not([hidden])');
  assert.equal(await alert(p), es('keys.taken'));
  assert.match(await p.text('keys-stop'), /F8/);
  await inspect(p.page, 'keys taken');
});

for (const language of ['en', 'es', 'ca'])
  scene(
    `a notice leaves room for the mouse and the speed in ${language}`,
    { library: library((_, all) => (all.language = language)), taken: ['stop'] },
    async (p) => {
      await p.page.waitForSelector('.alert:not([hidden])');
      const hidden = await p.page.evaluate(() => {
        const body = document.querySelector('.body');
        return body.scrollHeight - body.clientHeight;
      });
      assert.ok(hidden <= 0, `${hidden} px of the picture are out of sight`);
    },
  );
scene('another program has the keys of Stop from the start', { taken: ['stop'] }, async (p) => {
  assert.equal(await alert(p), es('taken', { keys: OLD }));
  assert.equal(await p.name('to-settings'), 'Ajustes');
  await inspect(p.page, 'taken');
  await picture(p.page, 'taken');
  await p.click('to-settings');
  assert.equal(await p.title(), 'Ajustes');
  assert.equal(await p.page.locator('.alert:not([hidden])').count(), 0);
  await inspect(p.page, 'taken, in the settings');
  await picture(p.page, 'taken-settings');
  assert.equal(await p.text('taken-stop'), es('taken', { keys: OLD }));
  await p.click('keys-stop');
  await p.page.keyboard.press('Control+Shift+F9');
  await p.click('ok');
  await p.page.waitForFunction(() => !document.getElementById('taken-stop'));
});

scene('a run keeps its keys', { report: ['running'] }, async (p) => {
  await p.click('settings');
  assert.deepEqual(
    [await p.enabled('keys-stop'), await p.enabled('delay'), await p.enabled('language')],
    [false, false, true],
  );
  await inspect(p.page, 'settings in a run');
  await picture(p.page, 'settings-running');
  // Stop is here too.
  await p.click('stop');
  await p.page.waitForSelector('#keys-stop:enabled');
});

scene(
  'the second shortcut has the name of what it does',
  { library: library((profile) => (profile.at = 'pointer')) },
  async (p) => {
    await p.click('settings');
    assert.equal(await p.text('keys-toggle'), 'Activar y desactivar Ctrl Alt F7');
    await p.click('help');
    const text = await p.page.locator('.body').textContent();
    assert.ok(text.includes('Ctrl + Alt + F7 lo activa y desactiva.'));
  },
);

scene('the help names the keys that stop it', {}, async (p) => {
  await p.click('settings');
  await p.click('help');
  assert.equal(await p.title(), 'Ayuda y privacidad');
  const text = await p.page.locator('.body').textContent();
  for (const part of [OLD, 'WebView2', 'no se conecta', 'prohíben'])
    assert.ok(text.includes(part), part);
  // The whole text can be read with the keyboard.
  await p.page.keyboard.press('Tab');
  assert.equal(await p.focused(), 'scroll');
  await p.page.keyboard.press('End');
  await until(p, () => document.querySelector('.body').scrollTop > 0);
});

for (const [theme, language] of [
  ['light', 'es'],
  ['dark', 'ca'],
  ['light', 'en'],
])
  scene(
    `settings and help, ${theme} in ${language}`,
    { library: library((_, all) => Object.assign(all, { theme, language })) },
    async (p) => {
      await p.click('settings');
      await inspect(p.page, `settings ${theme} ${language}`);
      await picture(p.page, `settings-${theme}-${language}`);
      await p.click('keys-toggle');
      await p.page.keyboard.press('Control+Alt+F6');
      await inspect(p.page, `keys ${theme} ${language}`);
      await picture(p.page, `keys-${theme}-${language}`);
      await p.page.keyboard.press('Escape');
      await closed(p);
      await p.click('help');
      await inspect(p.page, `help ${theme} ${language}`);
      await picture(p.page, `help-${theme}-${language}`);
    },
  );
