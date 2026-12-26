// After a restart the targets have to be found again, and the person says whether they are right.
import assert from 'node:assert/strict';
import { cookie, es, inspect, library, picture, scene } from '../stage.mjs';

const chrome = { program: 'Google Chrome' };
const question = (more) => ({ kind: 'ask', ...chrome, targets: 1, at: 1, of: 1, ...more });
const prepare = (p, ...answers) =>
  p.rust((answers) => window.fake.answers.push(...answers), answers);
const dialog = (p) => p.page.locator('dialog[open]');
const opened = (p) => dialog(p).waitFor();
const closed = (p) => p.page.waitForFunction(() => !document.querySelector('dialog[open]'));

scene('a target from before is confirmed once', {}, async (p) => {
  await prepare(p, question());
  await p.click('primary');
  await opened(p);
  const text = await dialog(p).textContent();
  assert.match(text, /^¿Es este tu objetivo\?OpenClick lo ha marcado en Google Chrome\./);
  assert.deepEqual([await p.count('next'), await p.face()], [0, 'rest']);
  // Nothing happens by accident with a key that is still held.
  assert.equal(await p.focused(), 'cancel');
  await p.click('ok');
  await closed(p);
  assert.equal(await p.state(), 'En marcha');
  assert.equal(await p.focused(), 'stop');
  assert.deepEqual(await p.asked(), [
    ['act', { intent: 'start' }],
    ['answer', { said: 'yes' }],
  ]);
});

scene('a double click on Start does not say yes', {}, async (p) => {
  await prepare(p, question());
  await p.click('primary');
  await opened(p);
  // The dialog has just come below the pointer.
  const { x, y, width, height } = await p.box('ok');
  assert.ok(Math.abs(x + width / 2 - 190) < 24, 'yes is where Start was');
  await p.page.mouse.click(x + width / 2, y + height / 2);
  await p.page.waitForTimeout(550);
  assert.equal(await dialog(p).count(), 1);
  await p.page.mouse.click(x + width / 2, y + height / 2);
  await closed(p);
  assert.equal(await p.state(), 'En marcha');
});

scene('a held Escape ends the question and not the run', {}, async (p) => {
  await p.phase('paused', 'resized');
  await prepare(p, question());
  await p.click('primary');
  await opened(p);
  await p.asked();
  for (let i = 0; i < 3; i++) await p.page.keyboard.down('Escape');
  await p.page.keyboard.up('Escape');
  await closed(p);
  assert.deepEqual(await p.asked(), [['answer', { said: 'cancel' }]]);
  assert.equal(await p.state(), 'En pausa');
});

scene('one of several windows', {}, async (p) => {
  await prepare(p, question({ of: 3 }), question({ at: 2, of: 3 }));
  await p.click('primary');
  await opened(p);
  assert.equal(await p.text('turn'), 'Ventana 1 de 3');
  await p.click('next');
  await p.says('turn', 'Ventana 2 de 3');
  assert.equal(await p.focused(), 'next');
  await p.click('ok');
  await closed(p);
  assert.deepEqual(
    (await p.asked()).map(([, { said }]) => said),
    [undefined, 'next', 'yes'],
  );
});

scene('several targets in one window are one question', {}, async (p) => {
  await prepare(p, question({ targets: 2 }));
  await p.click('primary');
  await opened(p);
  const text = await dialog(p).textContent();
  assert.ok(text.startsWith(es('ask.many') + es('ask.many.help', chrome)), text);
});

for (const way of ['the button', 'Escape'])
  scene(`the question is given up with ${way}`, {}, async (p) => {
    await prepare(p, question());
    await p.click('primary');
    await opened(p);
    await p.asked();
    if (way === 'Escape') await p.page.keyboard.press('Escape');
    else await p.click('cancel');
    await closed(p);
    assert.deepEqual(await p.asked(), [['answer', { said: 'cancel' }]]);
    assert.equal(await p.state(), '');
    assert.equal(await p.focused(), 'primary');
  });

scene('no window has the target', {}, async (p) => {
  await prepare(p, { kind: 'lost', ...chrome });
  await p.click('primary');
  await p.page.waitForSelector('.alert:not([hidden])');
  assert.equal(await p.page.locator('.alert').textContent(), es('lost', chrome));
  assert.equal(await p.state(), '');
  await inspect(p.page, 'lost');
  // It is over with the next thing that the person does.
  await p.click('primary');
  await p.page.waitForSelector('.alert', { state: 'hidden' });
});

scene('trying asks too, and then clicks', {}, async (p) => {
  await prepare(p, question());
  await p.click('try');
  await opened(p);
  await p.click('ok');
  await closed(p);
  await p.page.waitForSelector('#another');
  assert.equal(await p.text('line'), es('try.count'));
  assert.equal(await p.state(), '');
});

scene('somebody stops while the panel asks', {}, async (p) => {
  await prepare(p, question());
  await p.click('primary');
  await opened(p);
  // A second look shows that the question stays while Rust waits for the answer.
  await p.page.waitForTimeout(1300);
  assert.equal(await dialog(p).count(), 1);
  await p.asked();
  await p.rust(() => (window.fake.asking = false));
  await closed(p);
  assert.deepEqual(await p.asked(), []);
});

scene('Escape ends it while the next window is looked for', {}, async (p) => {
  await prepare(p, question({ of: 2 }), question({ at: 2, of: 2 }));
  await p.click('primary');
  await opened(p);
  const answer = await p.hold('answer');
  await p.asked();
  await p.click('next');
  assert.equal(await p.enabled('ok'), false);
  await p.page.keyboard.press('Escape');
  await closed(p);
  await answer();
  await p.page.waitForTimeout(200);
  assert.equal(await dialog(p).count(), 0);
  assert.deepEqual(await p.asked(), [
    ['answer', { said: 'next' }],
    ['answer', { said: 'cancel' }],
  ]);
});

scene('the shortcut starts through the panel', { wanted: true }, async (p) => {
  await p.page.waitForFunction(() => window.fake.report?.phase === 'running');
  assert.deepEqual(await p.asked(), [['act', { intent: 'start' }]]);
  await p.phase('paused', 'resized');
  await prepare(p, question());
  await p.rust(() => (window.fake.wanted = true));
  await opened(p);
  assert.deepEqual(await p.asked(), [['act', { intent: 'resume' }]]);
  await p.click('ok');
  await closed(p);
  await p.page.waitForFunction(() => window.fake.report?.phase === 'running');
});

scene('the new place of a target is not lost with the next change', {}, async (p) => {
  await prepare(p, question());
  await p.click('primary');
  await opened(p);
  // Rust keeps where the person has said that it is.
  await p.rust(
    (place) => {
      window.fake.library.profiles[0].targets[0].place = place;
    },
    Object.assign(cookie(), { point: { x: 77, y: 88 } }),
  );
  await p.click('ok');
  await closed(p);
  await p.click('stop');
  await p.click('button-right');
  await p.until((profile) => profile.button === 'right');
  assert.deepEqual((await p.profile()).targets[0].place.point, { x: 77, y: 88 });
});

for (const [theme, language] of [
  ['light', 'en'],
  ['dark', 'ca'],
])
  scene(
    `the question, ${theme} in ${language}`,
    { library: library((_, all) => Object.assign(all, { theme, language })) },
    async (p) => {
      await prepare(p, question({ targets: 2, at: 2, of: 3 }));
      await p.click('primary');
      await opened(p);
      await inspect(p.page, `question ${theme} ${language}`);
      await picture(p.page, `question-${theme}-${language}`);
    },
  );
