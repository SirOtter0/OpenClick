// The first screen: a mouse, a cable, and what gets the clicks.
import assert from 'node:assert/strict';
import { COOKIE, bare, cookie, es, inspect, library, picture, scene, words } from '../stage.mjs';

const TARGET = 'Un botón de Google Chrome. Elegir otro sitio';
const POINT = 'Un punto de Google Chrome. Elegir otro sitio';
const empty = (change = () => {}) =>
  library((profile, all) => {
    profile.targets = [];
    change(profile, all);
  });
const alone = (change = () => {}) =>
  library((profile, all) => {
    all.profiles = [profile];
    change(profile, all);
  });
const own = () =>
  library(({ targets: [target] }) => {
    Object.assign(target, { button: 'right', intervalMs: 250 });
  });
const limited = (change = () => {}) =>
  library((profile) => {
    profile.limit = { kind: 'count', value: 12000 };
    change(profile);
  });
const long = () =>
  library(({ targets: [target] }) => {
    target.place.program = 'A game with a name that is far too long for any window.exe';
  });
const within = (p) => p.page.evaluate(() => document.activeElement.localName);
const names = async (p, ...ids) => {
  const all = [];
  for (const id of ids) all.push(await p.name(id));
  return all;
};
const closed = (p) => p.page.waitForFunction(() => !document.querySelector('dialog[open]'));
/** The number on the mouse opens the exact speed. */
const speed = async (p, value) => {
  await p.click('rate');
  await p.write('speed', value);
  await p.click('ok');
  await closed(p);
};

scene('nothing is chosen yet', { library: empty() }, async (p) => {
  assert.equal(await p.state(), '');
  const missing = ['primary', 'try', 'limit', 'target'];
  for (const id of missing) assert.equal(await p.count(id), 0, id);
  // The mouse can be set now, and so can the place where it clicks.
  for (const id of ['button-right', 'rate', 'rate-slider', 'mode-sequence', 'at-pointer'])
    assert.equal(await p.enabled(id), true, id);
  assert.equal(await p.text('pick'), 'Elegir dónde');
  assert.equal(await p.text('line'), es('pick.help'));
  await p.rust((place) => window.fake.places.push(place), cookie());
  await p.click('pick');
  await p.page.waitForSelector('#primary');
  const [[pick, asked], [save, { library: sent }]] = await p.asked();
  assert.deepEqual([pick, save], ['pick', 'save']);
  assert.deepEqual([asked.button, asked.way], ['left', 'auto']);
  assert.match(asked.id, /^[0-9a-f]{24}$/);
  const [target] = sent.profiles[0].targets;
  assert.deepEqual(target, {
    ...{ id: asked.id, place: cookie(), way: 'auto', button: null, intervalMs: null },
  });
  assert.deepEqual(await names(p, 'target', 'rate', 'limit'), [
    TARGET,
    '10 clics por segundo',
    'Sin límite',
  ]);
  assert.equal(await p.text('line'), es('advice.free'));
  // The next step is where the last one was.
  assert.equal(await p.focused(), 'primary');
});

scene('the empty frame can be clicked too', { library: empty() }, async (p) => {
  await p.rust((place) => window.fake.places.push(place), cookie());
  await p.page.locator('.frame').click();
  await p.page.waitForSelector('#target');
});

for (const [language, target, others] of [
  [
    'en',
    'a button in Google Chrome. Choose another place',
    ['Left click', '10 clicks a second', 'Slower', 'Faster', 'Try', 'Start', 'No limit'],
  ],
  [
    'es',
    'un botón de Google Chrome. Elegir otro sitio',
    [
      ...['Clic izquierdo', '10 clics por segundo', 'Más lento', 'Más rápido'],
      ...['Probar', 'Iniciar', 'Sin límite'],
    ],
  ],
  [
    'ca',
    'un botó de Google Chrome. Tria un altre lloc',
    [
      ...['Clic esquerre', '10 clics per segon', 'Més lent', 'Més ràpid'],
      ...['Prova', 'Inicia', 'Sense límit'],
    ],
  ],
])
  scene(
    `every picture has a name in ${language}`,
    { library: library((_, all) => (all.language = language)) },
    async (p) => {
      assert.equal((await p.name('target')).toLowerCase(), target.toLowerCase());
      const ids = ['button-left', 'rate', 'slower', 'faster', 'try', 'primary', 'limit'];
      assert.deepEqual(await names(p, ...ids), others);
      // Whoever sees the pictures gets the names from the pointer.
      for (const id of ['button-left', 'button-double', 'target', 'at-pointer', 'mode-sequence'])
        assert.equal(await p.page.getAttribute('#' + id, 'title'), await p.name(id));
    },
  );

scene('choosing can be given up', {}, async (p) => {
  await p.click('target');
  await p.page.waitForTimeout(100);
  assert.deepEqual(
    (await p.asked()).map(([command]) => command),
    ['pick'],
  );
  assert.equal(await p.name('target'), TARGET);
  assert.equal(await p.focused(), 'target');
});

scene(
  'choosing again forgets the way that was tried',
  {
    library: library((profile) => {
      profile.targets[0].way = 'point';
      profile.targets[0].button = 'right';
    }),
  },
  async (p) => {
    await p.rust((place) => window.fake.places.push({ ...place, program: 'msedge.exe' }), cookie());
    await p.click('target');
    await p.page.waitForFunction(() => window.fake.library.profiles[0].targets[0].way === 'auto');
    const [[, asked]] = await p.asked();
    assert.deepEqual(asked, { id: COOKIE, button: 'right', way: 'auto' });
    const [target] = (await p.saved()).profiles[0].targets;
    assert.deepEqual(
      [target.id, target.button, target.place.program],
      [COOKIE, 'right', 'msedge.exe'],
    );
    assert.match(await p.text('target'), /Microsoft Edge/);
  },
);

scene('the parts of the mouse choose the click', {}, async (p) => {
  assert.equal(await p.chosen('button'), 'left');
  for (const name of ['right', 'middle', 'double', 'left']) {
    await p.click('button-' + name);
    await p.until((profile, name) => profile.button === name, name);
    assert.equal(await p.chosen('button'), name);
    assert.equal(await p.focused(), 'button-' + name);
  }
  // Only the left button presses the control.
  assert.equal(await p.name('target'), TARGET);
  await p.click('button-right');
  await p.page.waitForFunction((name) => {
    return document.getElementById('target').getAttribute('aria-label') === name;
  }, POINT);
});

scene('the only target says what is clicked', { library: own() }, async (p) => {
  // It has its own click and its own speed, and that is what a run does.
  assert.equal(await p.chosen('button'), 'right');
  assert.deepEqual(await names(p, 'target', 'rate'), [POINT, '4 clics por segundo']);
  await p.click('button-middle');
  await p.until(({ button, targets }) => button === 'middle' && targets[0].button === null);
  await p.click('faster');
  await p.until(({ intervalMs, targets }) => intervalMs === 200 && targets[0].intervalMs === null);
  assert.equal(await p.name('rate'), '5 clics por segundo');
});

scene('try another way until there is none', {}, async (p) => {
  await p.click('try');
  await p.page.waitForSelector('#another');
  // It asks what only the person can see.
  assert.equal(await p.text('line'), es('try.count'));
  assert.equal(await p.text('voice'), `Inactivo. ${es('try.sent')} ${es('try.count')}`);
  assert.deepEqual(await names(p, 'counted', 'another'), ['Sí', es('try.another')]);
  assert.deepEqual(await p.asked(), [['attempt', { id: COOKIE }]]);
  await inspect(p.page, 'the question');
  await p.click('another');
  await p.page.waitForFunction(() => window.fake.asked.length > 1);
  const [[save, { library: sent }], attempt] = await p.asked();
  assert.deepEqual([save, sent.profiles[0].targets[0].way], ['save', 'point']);
  assert.deepEqual(attempt, ['attempt', { id: COOKIE }]);
  await p.page.waitForFunction(
    (name) => document.getElementById('another')?.getAttribute('aria-label') === name,
    es('try.nothing'),
  );
  assert.equal(await p.name('target'), POINT);
  await p.click('another');
  await p.says('line', es('try.none'));
  assert.equal((await p.saved()).profiles[0].targets[0].way, 'auto');
  assert.equal(await p.count('another'), 0);
});

scene('a click that counted needs nothing else', {}, async (p) => {
  await p.click('try');
  await p.page.waitForSelector('#counted');
  await p.asked();
  await p.click('counted');
  await p.says('line', es('advice.free'));
  assert.deepEqual(await p.asked(), []);
  // The next thing to do has the focus.
  assert.equal(await p.focused(), 'primary');
});

for (const [outcome, text] of [
  ['skipped', es('try.skipped')],
  ['sight', bare('wait.sight')],
  ['silent', bare('wait.silent')],
  ['closed', bare('end.closed')],
])
  scene('try tells ' + outcome, {}, async (p) => {
    await p.rust((outcome) => window.fake.outcomes.push(outcome), outcome);
    await p.click('try');
    await p.says('line', text);
    // Nothing waits and nothing has ended, so nobody hears that either.
    assert.equal(await p.text('voice'), `Inactivo. ${text}`);
  });

scene('a program that takes long to answer', {}, async (p) => {
  const answer = await p.hold('attempt');
  await p.click('try');
  await p.click('try');
  await p.says('line', es('trying'));
  assert.equal(await p.focused(), 'try');
  await answer();
  await p.page.waitForSelector('#another');
  assert.equal((await p.asked()).length, 1);
  assert.equal(await p.focused(), 'try');
});

scene('start, pause, resume and stop', {}, async (p) => {
  const big = await p.box('primary');
  assert.deepEqual([await p.text('primary'), await p.text('try')], ['Iniciar', 'Probar']);
  assert.deepEqual([await p.count('stop'), await p.face()], [0, 'rest']);
  await p.click('primary');
  await p.page.waitForSelector('#stop');
  assert.deepEqual([await p.state(), await p.face()], ['En marcha', 'run']);
  assert.deepEqual([await p.text('stop'), await p.text('primary')], ['Detener', 'Pausar']);
  assert.equal(await p.text('statistics'), 'Detalles');
  // Nothing on the mouse can be changed now, and what does not matter is gone.
  for (const id of ['button-left', 'button-right', 'rate', 'target'])
    assert.equal(await p.enabled(id), false, id);
  for (const id of ['button-double', 'at-pointer', 'mode-click', 'rate-slider'])
    assert.equal(await p.count(id), 0, id);
  assert.equal(await p.text('line'), es('advice.free'));
  // Stop is where Start was, and so is the keyboard.
  assert.deepEqual([await p.box('stop'), await p.focused()], [big, 'stop']);
  await p.click('primary');
  await p.says('primary', 'Reanudar');
  assert.deepEqual([await p.state(), await p.face()], ['En pausa', 'wait']);
  // It stays there while it is paused.
  assert.deepEqual([await p.box('stop'), await p.focused()], [big, 'primary']);
  await p.click('primary');
  await p.says('primary', 'Pausar');
  await p.click('stop');
  await p.page.waitForSelector('#try');
  assert.deepEqual([await p.state(), await p.face()], ['', 'rest']);
  assert.deepEqual(await p.box('primary'), big);
  assert.deepEqual(
    (await p.asked()).map(([, { intent }]) => intent),
    ['start', 'pause', 'resume', 'stop'],
  );
});

scene('the mouse and its cable stay where they are', {}, async (p) => {
  const where = () =>
    p.page.evaluate(() => {
      const all = document.querySelectorAll('.scene, #button-left, #rate, #target, .cable');
      return [...all].map((node) => JSON.stringify(node.getBoundingClientRect()));
    });
  const before = await where();
  assert.equal(before.length, 5);
  await p.click('primary');
  await p.page.waitForSelector('#stop');
  assert.deepEqual(await where(), before);
  await p.phase('waiting', 'edge');
  assert.deepEqual(await where(), before);
});

const twice = async (p, id, next) => {
  const { x, y, width, height } = await p.box(id);
  const at = [x + width / 2, y + height / 2];
  await p.page.mouse.click(...at);
  await p.page.waitForSelector('#' + next);
  await p.page.mouse.click(...at, { clickCount: 2 });
  await p.page.waitForTimeout(150);
};
scene('a double click on Start does not stop it again', {}, async (p) => {
  await twice(p, 'primary', 'stop');
  assert.deepEqual(await p.asked(), [['act', { intent: 'start' }]]);
  // The keyboard does not have to wait.
  await p.page.keyboard.press('Enter');
  await p.page.waitForSelector('#try');
});
scene('a double click on Stop does not start again', { report: ['running'] }, async (p) => {
  await twice(p, 'stop', 'try');
  assert.deepEqual(await p.asked(), [['act', { intent: 'stop' }]]);
});
scene('the first click on a button that has just come counts', {}, async (p) => {
  // The run begins with the shortcut, and the person wants to stop it at once.
  await p.rust(() => window.fake.now('running'));
  await p.page.waitForSelector('#stop');
  await p.page.click('#stop');
  await p.page.waitForSelector('#try');
  assert.deepEqual(await p.asked(), [['act', { intent: 'stop' }]]);
});
scene('Stop counts right after another button', { report: ['running'] }, async (p) => {
  await p.page.click('#primary');
  await p.says('primary', 'Reanudar');
  await p.page.click('#stop');
  await p.page.waitForSelector('#try');
});
scene('quick clicks on one button all count', {}, async (p) => {
  for (let i = 0; i < 4; i++) await p.page.click('#faster');
  await p.until((profile) => profile.intervalMs === 1000 / 25);
});

scene('stop counts while something else takes long', { report: ['running'] }, async (p) => {
  const answer = await p.hold('act');
  await p.click('primary');
  await p.rust(() => (window.fake.slow.act = 0));
  await p.click('stop');
  await p.page.waitForSelector('#try');
  assert.equal(await p.state(), '');
  // The answer to Pause comes after that. It tells how it was before.
  await p.rust(() => {
    const { stats } = window.fake.report;
    window.fake.answers.push({ kind: 'done', status: { phase: 'paused', why: 'person', stats } });
  });
  await answer();
  // Another screen is drawn from what the panel believes now.
  await p.page.click('#settings');
  assert.equal(await p.state(), '');
});

scene('Escape stops', { report: ['running'] }, async (p) => {
  await p.page.keyboard.press('Escape');
  await p.page.waitForSelector('#try');
  assert.deepEqual(await p.asked(), [['act', { intent: 'stop' }]]);
  await p.page.keyboard.press('Escape');
  await p.page.waitForTimeout(100);
  assert.deepEqual(await p.asked(), []);
});

for (const [phase, why, state, face] of [
  ['waiting', 'sight', 'En espera', 'wait'],
  ['waiting', 'edge', 'En espera', 'wait'],
  ['waiting', 'gone', 'En espera', 'wait'],
  ['waiting', 'silent', 'En espera', 'wait'],
  ['paused', 'resized', 'En pausa', 'wait'],
  ['paused', 'slept', 'En pausa', 'wait'],
  ['paused', 'locked', 'En pausa', 'wait'],
  ['ended', 'limit', '', 'rest'],
  ['ended', 'done', '', 'rest'],
  ['ended', 'closed', '', 'rest'],
  ['ended', 'failed', '', 'rest'],
])
  scene(`${phase} says ${why}`, { report: ['running'] }, async (p) => {
    await p.phase(phase, why);
    const key = { waiting: 'wait', paused: 'pause', ended: 'end' }[phase] + '.' + why;
    assert.deepEqual([await p.state(), await p.face()], [state, face]);
    // The state is said once: at the top, or in the line when nothing is at the top.
    assert.equal(await p.text('line'), state ? bare(key) : es(key));
    // A reader hears it without looking for it.
    assert.equal(await p.text('voice'), es(key));
    await inspect(p.page, key);
  });

scene(
  'the end of a run is told until the person does something',
  { report: ['ended', 'limit', { actions: 100, elapsedMs: 10000 }] },
  async (p) => {
    assert.equal(await p.text('line'), es('end.limit'));
    assert.equal(await p.text('statistics'), '100 clics en 0:10');
    await p.click('button-right');
    await p.says('line', es('advice.part'));
    assert.equal(await p.text('voice'), `Inactivo. ${es('advice.part')}`);
    await p.page.waitForTimeout(1100);
    assert.equal(await p.text('line'), es('advice.part'));
  },
);

scene('what ends by itself leaves no key on Start', { report: ['running'] }, async (p) => {
  await p.page.focus('#stop');
  await p.phase('waiting', 'sight');
  assert.equal(await p.focused(), 'stop');
  await p.phase('ended', 'limit');
  assert.deepEqual([await p.text('primary'), await within(p)], ['Iniciar', 'footer']);
});

scene('what pauses by itself leaves no key on Resume', { report: ['running'] }, async (p) => {
  await p.page.focus('#primary');
  await p.phase('paused', 'resized');
  assert.deepEqual([await p.text('primary'), await within(p)], ['Reanudar', 'footer']);
});

scene('the counter goes on', { report: ['running'] }, async (p) => {
  assert.deepEqual([await p.text('stat-actions'), await p.text('stat-elapsed')], ['0', '0:00']);
  await p.rust(() =>
    window.fake.now('running', undefined, {
      ...{ actions: 12000, effectiveCps: 9.98, elapsedMs: 1200000 },
      ...{ meanLagMs: 0.42, maxLagMs: 12.3 },
    }),
  );
  await p.says('stat-actions', '12.000');
  assert.equal(await p.text('stat-elapsed'), '20:00');
  await p.click('statistics');
  assert.equal(await p.title(), 'Detalles');
  assert.deepEqual(await p.page.locator('dt, dd').allTextContents(), [
    ...['Clics', '12.000', 'Tiempo', '20:00', 'Velocidad real', '9,98 clics/s'],
    ...['Retraso medio', '0,42 ms', 'Retraso máximo', '12,3 ms'],
  ]);
  await inspect(p.page, 'details');
  await picture(p.page, 'details');
  // Stop is on every screen.
  assert.deepEqual([await p.text('stop'), await p.text('primary')], ['Detener', 'Pausar']);
  await p.click('reset');
  await p.page.waitForFunction(() => document.querySelector('dd').textContent === '0');
  await p.click('back');
  assert.equal(await p.focused(), 'statistics');
});

scene(
  'the counter of a very long run fits',
  { report: ['running', undefined, { actions: 1e9, elapsedMs: 7 * 86400000 - 1000 }] },
  async (p) => {
    assert.equal(await p.text('stat-actions'), '1.000.000.000');
    assert.equal(await p.text('stat-elapsed'), '167:59:59');
    const [left, right] = await p.page.evaluate(() => {
      const range = document.createRange();
      range.selectNodeContents(document.querySelector('#stat-actions'));
      const { left, right } = range.getBoundingClientRect();
      return [left, right];
    });
    assert.ok(left >= 20 && right <= 360, `${left} ${right}`);
    await picture(p.page, 'counter');
  },
);

scene('one click is not some clicks', { report: ['ended', 'person', { actions: 1 }] }, async (p) =>
  assert.equal(await p.text('statistics'), '1 clic en 0:00'),
);

scene(
  'the wait before the first click counts down',
  { report: ['running', undefined, { remainingDelayMs: 2300 }] },
  async (p) => {
    const both = async () => [await p.text('stat-actions'), await p.text('stat-elapsed')];
    assert.deepEqual(await both(), ['3', 'segundos para empezar']);
    await p.rust(() => window.fake.now('running', undefined, { remainingDelayMs: 900 }));
    await p.says('stat-actions', '1');
    assert.deepEqual(await both(), ['1', 'segundo para empezar']);
  },
);

scene('a double click is slower', {}, async (p) => {
  await p.click('button-double');
  await p.until((profile) => profile.intervalMs === 1000);
  assert.equal(await p.name('rate'), '1 clic por segundo');
  await p.click('button-left');
  await p.until((profile) => profile.button === 'left');
  assert.equal((await p.profile()).intervalMs, 1000);
});

scene('very fast clicks come with a warning', {}, async (p) => {
  assert.equal(await p.count('fast'), 0);
  await speed(p, '41');
  assert.equal(await p.text('fast'), es('fast'));
  assert.equal(await p.focused(), 'rate');
  await inspect(p.page, 'fast');
  await picture(p.page, 'fast');
  await speed(p, '40');
  assert.equal(await p.count('fast'), 0);
  await speed(p, '100');
  await p.until((profile) => Math.abs(profile.intervalMs - 10) < 1e-9);
});

scene('the turtle, the hare and the line between them', {}, async (p) => {
  await p.page.focus('#rate-slider');
  await p.page.keyboard.press('ArrowRight');
  await p.until((profile) => profile.intervalMs === 1000 / 12);
  assert.deepEqual(
    [await p.name('rate'), await p.focused()],
    ['12 clics por segundo', 'rate-slider'],
  );
  assert.equal(await p.page.getAttribute('#rate-slider', 'aria-valuetext'), '12 clics por segundo');
  await p.page.keyboard.press('Home');
  await p.until((profile) => profile.intervalMs === 1000);
  assert.equal(await p.name('rate'), '1 clic por segundo');
  await p.page.keyboard.press('End');
  await p.until((profile) => profile.intervalMs === 10);
  assert.equal(await p.text('fast'), es('fast'));
  await inspect(p.page, 'the highest speed');
  await p.click('slower');
  await p.until((profile) => profile.intervalMs === 1000 / 80);
  assert.equal(await p.focused(), 'slower');
  // A speed between two marks stays as it was written.
  await speed(p, '13');
  await p.until((profile) => profile.intervalMs === 1000 / 13);
  assert.equal(await p.name('rate'), '13 clics por segundo');
  await p.click('faster');
  await p.until((profile) => profile.intervalMs === 1000 / 15);
});

scene('seconds between clicks instead of clicks a second', {}, async (p) => {
  await p.click('rate');
  assert.equal(await p.focused(), 'speed');
  await inspect(p.page, 'speed');
  await picture(p.page, 'speed');
  await p.click('unit-ms');
  await p.until((profile) => profile.unit === 'ms');
  assert.deepEqual([await p.value('speed'), await p.focused()], ['0.1', 'unit-ms']);
  await p.click('more');
  await p.until((profile) => profile.intervalMs === 200);
  assert.equal(await p.focused(), 'speed');
  await p.write('speed', '2.5');
  await p.until((profile) => profile.intervalMs === 2500);
  await p.page.keyboard.press('Enter');
  await closed(p);
  assert.equal(await p.name('rate'), '2,5 segundos entre clics');
  await inspect(p.page, 'seconds');
  await picture(p.page, 'seconds');
  // The hare is still the fast end.
  await p.click('faster');
  await p.until((profile) => profile.intervalMs === 2000);
  await p.page.focus('#rate-slider');
  await p.page.keyboard.press('End');
  await p.until((profile) => profile.intervalMs === 10);
  await p.page.keyboard.press('Home');
  await p.until((profile) => profile.intervalMs === 600000);
  await inspect(p.page, 'ten minutes');
});

scene('a wrong number stays in its dialog', {}, async (p) => {
  await p.click('rate');
  await p.write('speed', '101');
  assert.equal(await p.page.getAttribute('#speed', 'aria-invalid'), 'true');
  await p.click('ok');
  assert.equal(await p.page.locator('dialog[open]').count(), 1);
  assert.equal(await p.focused(), 'speed');
  // What was right before still counts.
  await p.page.keyboard.press('Escape');
  await closed(p);
  assert.deepEqual([await p.name('rate'), await p.focused()], ['10 clics por segundo', 'rate']);
  assert.deepEqual(await p.asked(), []);
});

scene('a limit by number and by time', {}, async (p) => {
  await p.click('limit');
  assert.equal(await p.chosen('limit'), 'infinite');
  assert.equal(await p.count('limit-value'), 0);
  await picture(p.page, 'limit-none');
  await p.click('limit-count');
  await p.until((profile) => profile.limit.value === 100);
  assert.deepEqual([await p.value('limit-value'), await p.focused()], ['100', 'limit-count']);
  await p.click('more');
  await p.until((profile) => profile.limit.value === 200);
  await p.click('less');
  await p.click('less');
  await p.until((profile) => profile.limit.value === 90);
  await p.write('limit-value', '250');
  await p.until((profile) => profile.limit.value === 250);
  await inspect(p.page, 'limit');
  await picture(p.page, 'limit');
  await p.click('ok');
  await closed(p);
  assert.deepEqual([await p.text('limit'), await p.focused()], ['250 clics', 'limit']);
  await p.click('limit');
  await p.click('limit-duration');
  await p.until((profile) => profile.limit.kind === 'duration');
  assert.deepEqual((await p.profile()).limit, { kind: 'duration', value: 600000 });
  await p.write('limit-value', '2.5');
  await p.until((profile) => profile.limit.value === 150000);
  await p.click('ok');
  await closed(p);
  assert.equal(await p.text('limit'), '2,5 min');
  await p.click('limit');
  await p.click('limit-infinite');
  await p.click('ok');
  await p.until((profile) => profile.limit.kind === 'infinite');
});

scene('a click beside the dialog closes it', {}, async (p) => {
  await p.click('limit');
  await p.click('limit-count');
  await p.page.mouse.click(190, 60);
  await closed(p);
  assert.equal(await p.text('limit'), '100 clics');
});

scene('the way to the limit goes around Stop', { library: limited() }, async (p) => {
  assert.equal(await p.count('progress'), 0);
  assert.equal(await p.text('limit'), '12.000 clics');
  await p.click('primary');
  await p.page.waitForSelector('#stop');
  await p.rust(() => window.fake.now('running', undefined, { actions: 5000, progress: 0.42 }));
  await p.says('stat-actions', '5.000');
  assert.equal(await p.page.getAttribute('#progress', 'aria-valuenow'), '42');
  await inspect(p.page, 'progress');
  await picture(p.page, 'progress');
  // It does not get in the way of the click.
  await p.click('stop');
  await p.page.waitForSelector('#try');
});

scene('the chosen limit stays when it is pressed again', {}, async (p) => {
  await p.click('limit');
  await p.click('limit-count');
  await p.write('limit-value', '250');
  await p.until((profile) => profile.limit.value === 250);
  await p.click('limit-count');
  assert.equal(await p.value('limit-value'), '250');
  await p.click('ok');
  await closed(p);
  assert.equal(await p.text('limit'), '250 clics');
});

scene('a change that cannot be saved is taken back', {}, async (p) => {
  await p.rust(() => (window.fake.faults.save = 'storage'));
  await p.click('button-right');
  await p.page.waitForSelector('.alert:not([hidden])');
  assert.match(await p.page.textContent('.alert'), new RegExp(es('storage').slice(0, 30)));
  assert.equal(await p.chosen('button'), 'left');
  await inspect(p.page, 'not saved');
  await picture(p.page, 'not-saved');
  await p.rust(() => delete window.fake.faults.save);
  await p.click('button-middle');
  await p.page.waitForFunction(() => window.fake.library.profiles[0].button === 'middle');
  assert.equal(await p.page.locator('.alert').isVisible(), false);
});

scene('nothing starts with what could not be saved', {}, async (p) => {
  await p.rust(() => (window.fake.faults.save = 'storage'));
  const answer = await p.hold('save');
  await p.click('button-right');
  await p.click('primary');
  await answer();
  await p.page.waitForSelector('.alert:not([hidden])');
  await p.page.waitForTimeout(100);
  assert.deepEqual(
    (await p.asked()).filter(([command]) => command === 'act'),
    [],
  );
});

scene('many quick changes end in one file', {}, async (p) => {
  await p.rust(() => (window.fake.slow.save = 60));
  await p.click('rate');
  for (const speed of ['11', '12', '13', '14', '15', '16']) await p.write('speed', speed);
  await p.click('ok');
  await p.click('primary');
  await p.page.waitForSelector('#stop');
  assert.ok(Math.abs((await p.saved()).profiles[0].intervalMs - 62.5) < 1e-9);
});

scene('an error of Rust has words', {}, async (p) => {
  await p.rust(() => (window.fake.faults.act = 'something else'));
  await p.click('primary');
  await p.page.waitForSelector('.alert:not([hidden])');
  assert.ok((await p.page.textContent('.alert')).length > 10);
  assert.equal(await p.state(), '');
  assert.equal(await p.enabled('primary'), true);
  await p.page.click('.alert button');
  assert.equal(await p.page.locator('.alert').isVisible(), false);
});

for (const [issue, key, more] of [
  ['damaged', 'damagedHelp', true],
  ['newer', 'newerHelp', false],
  ['storage', 'unreadableHelp', false],
])
  scene('the file is ' + issue, { library: null, issue, system: 'ca' }, async (p) => {
    const ca = (name) => words[name][2];
    const text = await p.page.textContent('.shell');
    assert.ok(text.includes(ca('damaged')) && text.includes(ca(key)));
    assert.equal(await p.count('recover'), more ? 1 : 0);
    await inspect(p.page, issue);
    await picture(p.page, issue);
    await p.rust((library) => (window.fake.fresh = library), empty());
    if (more) {
      await p.click('recover');
      await p.page.waitForSelector('#pick');
      return;
    }
    await p.rust((library) => Object.assign(window.fake, { library, issue: null }), library());
    await p.click('again');
    await p.page.waitForSelector('#primary');
  });

scene('a held Enter does not press again', {}, async (p) => {
  await p.page.focus('#primary');
  await p.page.keyboard.down('Enter');
  await p.page.waitForSelector('#stop');
  assert.equal(await p.focused(), 'stop');
  for (let i = 0; i < 5; i++) await p.page.keyboard.down('Enter');
  await p.page.keyboard.up('Enter');
  await p.page.waitForTimeout(100);
  assert.deepEqual(await p.asked(), [['act', { intent: 'start' }]]);
});

scene('Enter counts again after the panel was away', {}, async (p) => {
  // It hides while the person chooses, so it does not hear that the key comes up. For the browser
  // the next Enter within two seconds is then one that is still held.
  await p.page.focus('#target');
  await p.page.keyboard.down('Enter');
  await p.page.waitForFunction(() => window.fake.asked.some(([name]) => name === 'pick'));
  await p.page.evaluate(() => window.dispatchEvent(new window.Event('blur')));
  await p.asked();
  await p.page.focus('#primary');
  await p.page.keyboard.down('Enter');
  await p.page.waitForSelector('#stop', { timeout: 2000 });
  for (let i = 0; i < 5; i++) await p.page.keyboard.down('Enter');
  await p.page.keyboard.up('Enter');
  await p.page.waitForTimeout(100);
  const acts = (await p.asked()).filter(([name]) => name === 'act');
  assert.deepEqual(acts, [['act', { intent: 'start' }]]);
});

scene('the right button opens no menu, except where text is written', {}, async (p) => {
  const prevented = (selector) =>
    p.page.evaluate((selector) => {
      const event = new window.Event('contextmenu', { bubbles: true, cancelable: true });
      document.querySelector(selector).dispatchEvent(event);
      return event.defaultPrevented;
    }, selector);
  await p.click('rate');
  assert.deepEqual([await prevented('.scene'), await prevented('#speed')], [true, false]);
});

scene('several profiles are at the top, and one is not', { library: empty() }, async (p) => {
  await p.choose('profile', '00000000000000000000000b');
  await p.until((profile) => profile.name === 'Dos programas');
  assert.equal(await p.chosen('mode'), 'sequence');
  assert.equal(await p.focused(), 'profile');
  await inspect(p.page, 'another profile');
});
scene('one profile needs no choice', { library: alone() }, async (p) => {
  assert.equal(await p.count('profile'), 0);
  await picture(p.page, 'alone');
});
scene(
  'the counter belongs to the profile that ran',
  { report: ['ended', 'limit', { actions: 100 }] },
  async (p) => {
    await p.asked();
    await p.choose('profile', '00000000000000000000000b');
    await p.page.waitForFunction(() => window.fake.report.stats.actions === 0);
    assert.equal(await p.count('statistics'), 0);
  },
);

for (const language of ['en', 'es', 'ca'])
  for (const theme of ['light', 'dark'])
    scene(
      `looks right in ${language} and ${theme}`,
      {
        library: library((_, all) => Object.assign(all, { language, theme })),
      },
      async (p) => {
        const fits = async (name) => {
          await picture(p.page, `${name}-${language}-${theme}`);
          await inspect(p.page, name);
          const found = await p.page.evaluate(() => {
            const area = document.querySelector('.body');
            const { bottom } = document.querySelector('footer').getBoundingClientRect();
            return { bottom: Math.round(bottom), scroll: area.scrollHeight - area.clientHeight };
          });
          assert.deepEqual(found, { bottom: 528, scroll: 0 }, name);
        };
        await fits('main');
        await p.click('try');
        await p.page.waitForSelector('#another');
        await fits('tried');
        await p.phase('running', undefined, { actions: 1284, elapsedMs: 128400 });
        await fits('running');
        assert.equal(await p.count('another'), 0);
        await p.phase('waiting', 'edge', { actions: 1284, elapsedMs: 128400 });
        await fits('waiting');
        await p.phase('paused', 'resized', { actions: 1284, elapsedMs: 128400 });
        await fits('paused');
        await p.phase('ended', 'limit', { actions: 1284, elapsedMs: 128400 });
        await fits('ended');
      },
    );

for (const language of ['en', 'es', 'ca'])
  scene(
    `the first time in ${language}`,
    { library: empty((_, all) => Object.assign(all, { language, theme: 'light' })) },
    async (p) => {
      await picture(p.page, `first-${language}`);
      await inspect(p.page, 'first');
    },
  );

scene('a long name ends in dots and is there as a whole', { library: long() }, async (p) => {
  await inspect(p.page, 'long');
  const { height } = await p.box('target');
  assert.ok(height <= 116, `${height}`);
  assert.match(await p.page.getAttribute('#target', 'title'), /far too long for any window/);
  await picture(p.page, 'long');
});

scene('everything can be reached with the keyboard and shows it', {}, async (p) => {
  const seen = [];
  for (let i = 0; i < 40; i++) {
    await p.page.keyboard.press('Tab');
    const now = await p.page.evaluate(() => {
      const node = document.activeElement;
      const ring = (one) => {
        if (!one) return false;
        const { outlineStyle, outlineWidth } = getComputedStyle(one);
        return outlineStyle !== 'none' && parseFloat(outlineWidth) >= 2;
      };
      return {
        id: node === document.body ? '' : node.id || node.textContent,
        // A round button shows it around its picture.
        shown: ring(node) || ring(node.querySelector('.disc')),
      };
    });
    // After the last one the browser itself has the focus.
    if (!now.id) break;
    seen.push(now);
  }
  assert.deepEqual(
    seen.filter(({ shown }) => !shown).map(({ id }) => id),
    [],
  );
  assert.deepEqual(
    seen.map(({ id }) => id),
    [
      ...['profile', 'mode-click', 'mode-sequence', 'settings'],
      ...['button-left', 'button-middle', 'button-right', 'button-double', 'rate'],
      ...['target', 'at-targets', 'at-pointer', 'slower', 'rate-slider', 'faster'],
      ...['try', 'primary', 'limit'],
    ],
  );
});

scene(
  'a small window keeps Start and Stop in view',
  { height: 360, library: limited((profile) => (profile.delayMs = 3000)) },
  async (p) => {
    const inside = async (id) => {
      const { y, height } = await p.box(id);
      return y >= 0 && y + height <= 360;
    };
    assert.ok((await inside('primary')) && (await inside('try')));
    await picture(p.page, 'small');
    await p.click('primary');
    await p.page.waitForSelector('#stop');
    assert.ok((await inside('primary')) && (await inside('stop')));
    await inspect(p.page, 'small');
    await picture(p.page, 'small-running');
  },
);

scene('high contrast', { media: { forcedColors: 'active' } }, async (p) => {
  await picture(p.page, 'contrast');
  // Windows gives the colours, and axe looks at those of the page.
  await inspect(p.page, 'contrast', ['color-contrast']);
  await p.phase('running', undefined, { actions: 1284, elapsedMs: 128400, progress: 0.4 });
  await picture(p.page, 'contrast-running');
});

scene(
  'follows the colors of Windows until the person chooses',
  {
    library: library((_, all) => (all.theme = 'auto')),
    media: { colorScheme: 'light' },
  },
  async (p) => {
    const paper = () =>
      p.page.evaluate(() => getComputedStyle(document.querySelector('.shell')).backgroundColor);
    assert.equal(await paper(), 'rgb(255, 255, 255)');
    await p.page.emulateMedia({ colorScheme: 'dark' });
    assert.equal(await paper(), 'rgb(14, 24, 54)');
    // The two that say how it goes are the same day and night.
    await p.phase('running');
    assert.equal(await paper(), 'rgb(23, 78, 223)');
    await p.phase('waiting', 'sight');
    assert.equal(await paper(), 'rgb(255, 207, 92)');
  },
);

scene('opened during a run', { report: ['running', undefined, { actions: 40 }] }, async (p) => {
  assert.deepEqual([await p.state(), await p.face()], ['En marcha', 'run']);
  assert.equal(await p.count('stop'), 1);
  assert.equal(await p.text('stat-actions'), '40');
});

scene(
  'the color grows out of the button, unless Windows shows no motion',
  { media: { reducedMotion: 'no-preference' } },
  async (p) => {
    const old = () => p.page.locator('.ghost').count();
    const places = (where) =>
      p.page.evaluate((where) => {
        const all = [...document.querySelectorAll(where + ' :not(option)')];
        return all.map((node) => {
          const { x, y, width, height } = node.getBoundingClientRect();
          return [node.localName, ...[x, y, width, height].map(Math.round)].join(' ');
        });
      }, where);
    // Nearly still, so that a slow machine has the time to look at it.
    const film = await p.page.context().newCDPSession(p.page);
    const pace = (playbackRate) => film.send('Animation.setPlaybackRate', { playbackRate });
    await film.send('Animation.enable');
    await pace(0.01);
    const before = await places('.shell');
    await p.click('primary');
    await p.page.waitForSelector('#stop');
    assert.deepEqual(await places('.ghost'), before);
    // What was there before is only a picture now.
    assert.deepEqual([await old(), await p.count('stop'), await p.state()], [1, 1, 'En marcha']);
    assert.equal(
      await p.page.locator('.ghost').evaluate((node) => node.inert && node.ariaHidden),
      'true',
    );
    assert.equal(await p.page.locator('.ghost [id]').count(), 0);
    await pace(1);
    await p.page.waitForFunction(() => !document.querySelector('.ghost'));
    await pace(0.01);
    // Wherever the person has scrolled to.
    await p.click('settings');
    await p.page.locator('.body').evaluate((area) => area.scrollTo(0, 1000));
    const scrolled = await places('.shell');
    await p.click('stop');
    await p.page.waitForFunction(() => !document.getElementById('stop'));
    assert.equal(await old(), 1);
    assert.deepEqual(await places('.ghost'), scrolled);
    await pace(1);
    await p.page.waitForFunction(() => !document.querySelector('.ghost'));
  },
);
scene('no motion for those who do not want it', {}, async (p) => {
  await p.click('primary');
  await p.page.waitForSelector('#stop');
  assert.equal(await p.page.locator('.ghost').count(), 0);
  const moving = await p.page.evaluate(() => document.getAnimations().length);
  assert.equal(moving, 0);
});
scene(
  'the dots move only while it clicks',
  { media: { reducedMotion: 'no-preference' }, report: ['running'] },
  async (p) => {
    const moving = () =>
      p.page.evaluate(() => getComputedStyle(document.querySelector('.dots')).animationName);
    assert.equal(await moving(), 'go');
    await p.phase('waiting', 'sight');
    assert.equal(await p.page.locator('.dots').isVisible(), false);
  },
);
