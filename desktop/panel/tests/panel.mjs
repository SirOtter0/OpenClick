// The panel in a browser: node desktop/panel/tests/panel.mjs [part of a name]
// Build it first. CHECK_BROWSER=msedge uses the browser that draws it on Windows.
import assert from 'node:assert/strict';
import { cookie, inspect, library, picture, play, scene, words } from './stage.mjs';

const es = (key) => words[key][1];
const bare = (key) => {
  const text = es(key).split(': ')[1];
  return text[0].toUpperCase() + text.slice(1);
};
const empty = (change = () => {}) =>
  library((profile, all) => {
    profile.targets = [];
    change(profile, all);
  });
const COOKIE = '0000000000000000000000a1';

scene('nothing is chosen yet', { library: empty() }, async (p) => {
  assert.equal(await p.state(), 'Inactivo');
  assert.equal(await p.enabled('primary'), false);
  assert.equal(await p.text('line'), '');
  await p.rust((place) => window.fake.places.push(place), cookie());
  await p.click('pick');
  await p.page.waitForSelector('#primary:enabled');
  const [[pick, asked], [save, { library: sent }]] = await p.asked();
  assert.deepEqual([pick, save], ['pick', 'save']);
  assert.deepEqual([asked.button, asked.way], ['left', 'auto']);
  assert.match(asked.id, /^[0-9a-f]{24}$/);
  const [target] = sent.profiles[0].targets;
  assert.deepEqual(target, {
    ...{ id: asked.id, place: cookie(), way: 'auto', button: null, intervalMs: null },
  });
  assert.match(await p.text('target'), /Google Chrome · Botón/);
  assert.equal(await p.text('line'), es('advice.free'));
  assert.equal(await p.focused(), 'pick');
});

scene('choosing can be given up', {}, async (p) => {
  await p.click('pick');
  await p.page.waitForTimeout(100);
  assert.deepEqual(
    (await p.asked()).map(([command]) => command),
    ['pick'],
  );
  assert.match(await p.text('target'), /Google Chrome · Botón/);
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
    await p.click('pick');
    await p.page.waitForFunction(() => window.fake.library.profiles[0].targets[0].way === 'auto');
    const [[, asked]] = await p.asked();
    assert.deepEqual(asked, { id: COOKIE, button: 'right', way: 'auto' });
    const [target] = (await p.saved()).profiles[0].targets;
    assert.deepEqual(
      [target.id, target.button, target.place.program],
      [COOKIE, 'right', 'msedge.exe'],
    );
  },
);

scene('try another way until there is none', {}, async (p) => {
  await p.click('try');
  await p.page.waitForSelector('#another');
  assert.equal(await p.text('line'), es('try.sent') + ' ' + es('try.another'));
  assert.deepEqual(await p.asked(), [['attempt', { id: COOKIE }]]);
  await p.click('another');
  await p.page.waitForFunction(() => window.fake.asked.length > 1);
  const [[save, { library: sent }], attempt] = await p.asked();
  assert.deepEqual([save, sent.profiles[0].targets[0].way], ['save', 'point']);
  assert.deepEqual(attempt, ['attempt', { id: COOKIE }]);
  await p.page.waitForFunction(
    (text) => document.querySelector('#another')?.textContent === text,
    es('try.nothing'),
  );
  assert.match(await p.text('target'), /212, 431/);
  await p.click('another');
  await p.page.waitForFunction(
    (text) => document.querySelector('#line')?.textContent === text,
    es('try.none'),
  );
  assert.equal((await p.saved()).profiles[0].targets[0].way, 'auto');
  assert.equal(await p.count('another'), 0);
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
    await p.page.waitForFunction(
      (text) => document.querySelector('#line')?.textContent === text,
      text,
    );
  });

scene('a program that takes long to answer', {}, async (p) => {
  await p.rust(() => (window.fake.slow.attempt = 900));
  await p.click('try');
  await p.click('try');
  await p.page.waitForFunction(
    (text) => document.querySelector('#line')?.textContent === text,
    es('trying'),
  );
  assert.equal(await p.focused(), 'try');
  await p.page.waitForSelector('#another');
  assert.equal((await p.asked()).length, 1);
  assert.equal(await p.focused(), 'try');
});

scene('start, pause, resume and stop', {}, async (p) => {
  assert.equal(await p.text('primary'), 'Iniciar');
  assert.equal(await p.count('stop'), 0);
  await p.click('primary');
  await p.page.waitForSelector('#stop');
  assert.equal(await p.state(), 'En marcha');
  assert.equal(await p.text('primary'), 'Pausar');
  assert.equal(await p.enabled('speed'), false);
  assert.equal(await p.enabled('pick'), false);
  assert.match(await p.text('line'), new RegExp(es('advice.free')));
  await p.click('primary');
  await p.page.waitForFunction(() => document.querySelector('#primary').textContent === 'Reanudar');
  assert.equal(await p.state(), 'En pausa');
  await p.click('primary');
  await p.page.waitForFunction(() => document.querySelector('#primary').textContent === 'Pausar');
  await p.click('stop');
  await p.page.waitForSelector('#try');
  assert.equal(await p.state(), 'Inactivo');
  assert.deepEqual(
    (await p.asked()).map(([, { intent }]) => intent),
    ['start', 'pause', 'resume', 'stop'],
  );
});

scene('stop counts while something else takes long', { report: ['running'] }, async (p) => {
  await p.rust(() => (window.fake.slow.act = 600));
  await p.click('primary');
  await p.click('stop');
  await p.page.waitForSelector('#try');
  assert.equal(await p.state(), 'Inactivo');
  await p.page.waitForTimeout(700);
  assert.equal(await p.state(), 'Inactivo');
});

scene('Escape stops', { report: ['running'] }, async (p) => {
  await p.page.keyboard.press('Escape');
  await p.page.waitForSelector('#try');
  assert.deepEqual(await p.asked(), [['act', { intent: 'stop' }]]);
  await p.page.keyboard.press('Escape');
  await p.page.waitForTimeout(100);
  assert.deepEqual(await p.asked(), []);
});

for (const [phase, why, state, key] of [
  ['waiting', 'sight', 'En espera', 'wait.sight'],
  ['waiting', 'edge', 'En espera', 'wait.edge'],
  ['waiting', 'gone', 'En espera', 'wait.gone'],
  ['waiting', 'silent', 'En espera', 'wait.silent'],
  ['paused', 'resized', 'En pausa', 'pause.resized'],
  ['paused', 'slept', 'En pausa', 'pause.slept'],
  ['ended', 'limit', 'Terminado', 'end.limit'],
  ['ended', 'done', 'Terminado', 'end.done'],
  ['ended', 'closed', 'Terminado', 'end.closed'],
  ['ended', 'failed', 'Terminado', 'end.failed'],
])
  scene(`${phase} says ${why}`, { report: ['running'] }, async (p) => {
    await p.phase(phase, why);
    assert.equal(await p.state(), state);
    assert.match(await p.text('line'), new RegExp('^' + es(key)));
    // A reader hears it without looking for it.
    assert.equal(await p.text('voice'), `${state}. ${es(key)}`);
    await inspect(p.page, key);
  });

scene(
  'the end of a run is told until the person does something',
  { report: ['ended', 'limit'] },
  async (p) => {
    assert.equal(await p.text('line'), es('end.limit'));
    await p.page.selectOption('#button', 'right');
    assert.equal(await p.state(), 'Inactivo');
    assert.equal(await p.text('line'), es('advice.part'));
    await p.page.waitForTimeout(1100);
    assert.equal(await p.state(), 'Inactivo');
  },
);

scene('the counter goes on', { report: ['running'] }, async (p) => {
  await p.rust(() =>
    window.fake.now('running', undefined, {
      actions: 12000,
      effectiveCps: 9.98,
      elapsedMs: 1200000,
    }),
  );
  await p.page.waitForFunction(
    () => document.querySelector('#stat-actions').textContent === '12.000',
  );
  assert.equal(await p.text('stat-effective'), '9,98');
  assert.equal(await p.text('stat-elapsed'), '20:00');
  await p.click('statistics');
  assert.equal(await p.text('stat-requested'), '10');
  assert.equal(await p.text('stat-status'), 'En marcha');
  await inspect(p.page, 'statistics');
  await p.page.click('header button');
  assert.equal(await p.focused(), 'statistics');
});

scene('a double click is slower', {}, async (p) => {
  await p.page.selectOption('#button', 'double');
  assert.equal((await p.saved()).profiles[0].intervalMs, 700);
  assert.equal(await p.page.inputValue('#speed'), '1.42857');
  await p.page.selectOption('#button', 'left');
  assert.equal((await p.saved()).profiles[0].intervalMs, 700);
});

scene('very fast clicks come with a warning', {}, async (p) => {
  assert.equal(await p.count('fast'), 0);
  await p.page.fill('#speed', '41');
  assert.equal(await p.text('fast'), es('fast'));
  assert.equal(await p.focused(), 'speed');
  await p.page.fill('#speed', '40');
  assert.equal(await p.count('fast'), 0);
  await p.page.fill('#speed', '100');
  assert.equal(await p.page.locator('#speed').getAttribute('aria-invalid'), 'false');
  assert.ok(Math.abs((await p.saved()).profiles[0].intervalMs - 10) < 1e-9);
  await inspect(p.page, 'fast');
});

scene('a wrong number gets the focus and nothing starts', {}, async (p) => {
  await p.page.fill('#speed', '101');
  await p.click('primary');
  await p.page.waitForTimeout(100);
  assert.equal(await p.focused(), 'speed');
  assert.deepEqual(await p.asked(), []);
});

scene('a limit by number and by time', {}, async (p) => {
  await p.page.selectOption('#limit', 'count');
  await p.page.fill('#limit-value', '250');
  await p.page.waitForFunction(() => window.fake.library.profiles[0].limit.value === 250);
  await p.page.selectOption('#limit', 'duration');
  assert.deepEqual((await p.saved()).profiles[0].limit, { kind: 'duration', value: 10000 });
  await inspect(p.page, 'limit');
});

scene('a change that cannot be saved is taken back', {}, async (p) => {
  await p.rust(() => (window.fake.faults.save = 'storage'));
  await p.page.selectOption('#button', 'right');
  await p.page.waitForSelector('.alert:not([hidden])');
  assert.match(await p.page.textContent('.alert'), new RegExp(es('storage').slice(0, 30)));
  assert.equal(await p.page.inputValue('#button'), 'left');
  await inspect(p.page, 'not saved');
  await p.rust(() => delete window.fake.faults.save);
  await p.page.selectOption('#button', 'middle');
  await p.page.waitForFunction(() => window.fake.library.profiles[0].button === 'middle');
  assert.equal(await p.page.locator('.alert').isVisible(), false);
});

scene('nothing starts with what could not be saved', {}, async (p) => {
  await p.rust(() => {
    window.fake.faults.save = 'storage';
    window.fake.slow.save = 1000;
  });
  await p.page.selectOption('#button', 'right');
  await p.click('primary');
  await p.page.waitForSelector('.alert:not([hidden])');
  await p.page.waitForTimeout(100);
  assert.deepEqual(
    (await p.asked()).filter(([command]) => command === 'act'),
    [],
  );
});

scene('many quick changes end in one file', {}, async (p) => {
  await p.rust(() => (window.fake.slow.save = 60));
  for (const speed of ['11', '12', '13', '14', '15', '16']) await p.page.fill('#speed', speed);
  await p.click('primary');
  await p.page.waitForSelector('#stop');
  assert.ok(Math.abs((await p.saved()).profiles[0].intervalMs - 62.5) < 1e-9);
});

scene('an error of Rust has words', {}, async (p) => {
  await p.rust(() => (window.fake.faults.act = 'something else'));
  await p.click('primary');
  await p.page.waitForSelector('.alert:not([hidden])');
  assert.ok((await p.page.textContent('.alert')).length > 10);
  assert.equal(await p.state(), 'Inactivo');
  assert.equal(await p.enabled('primary'), true);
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
    await p.rust((library) => (window.fake.fresh = library), empty());
    if (more) {
      await p.click('recover');
      await p.page.waitForSelector('#primary');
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
  for (let i = 0; i < 5; i++) await p.page.keyboard.down('Enter');
  await p.page.keyboard.up('Enter');
  assert.equal(await p.text('primary'), 'Pausar');
  await p.page.focus('#primary');
  await p.phase('ended', 'closed');
  assert.equal(await p.focused(), 'primary');
});

scene('the right button opens no menu, except where text is written', {}, async (p) => {
  const prevented = (selector) =>
    p.page.evaluate((selector) => {
      const event = new window.Event('contextmenu', { bubbles: true, cancelable: true });
      document.querySelector(selector).dispatchEvent(event);
      return event.defaultPrevented;
    }, selector);
  assert.deepEqual([await prevented('.clicker'), await prevented('#speed')], [true, false]);
});

for (const language of ['en', 'es', 'ca'])
  for (const theme of ['light', 'dark'])
    scene(
      `looks right in ${language} and ${theme}`,
      {
        library: library((_, all) => Object.assign(all, { language, theme })),
      },
      async (p) => {
        await picture(p.page, `main-${language}-${theme}`);
        await inspect(p.page, 'main');
        const { bottom, scroll } = await p.page.evaluate(() => ({
          bottom: document.querySelector('footer').getBoundingClientRect().bottom,
          scroll:
            document.querySelector('.configuration').scrollHeight -
            document.querySelector('.configuration').clientHeight,
        }));
        assert.deepEqual({ bottom: Math.round(bottom), scroll }, { bottom: 640, scroll: 0 });
        await p.click('try');
        await p.page.waitForSelector('#another');
        await picture(p.page, `tried-${language}-${theme}`);
        await inspect(p.page, 'tried');
        await p.phase('waiting', 'edge', { progress: 0.4, actions: 1284 });
        await picture(p.page, `waiting-${language}-${theme}`);
        await inspect(p.page, 'waiting');
      },
    );

scene('everything can be reached with the keyboard and shows it', {}, async (p) => {
  const seen = [];
  for (let i = 0; i < 40; i++) {
    await p.page.keyboard.press('Tab');
    const now = await p.page.evaluate(() => {
      const node = document.activeElement;
      const { outlineStyle, outlineWidth } = getComputedStyle(node);
      return {
        id: node === document.body ? '' : node.id || node.textContent,
        shown: outlineStyle !== 'none' && parseFloat(outlineWidth) >= 2,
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
  for (const id of ['speed', 'button', 'limit', 'pick', 'targets', 'primary', 'try', 'statistics'])
    assert.ok(
      seen.some((node) => node.id === id),
      id,
    );
});

scene(
  'a small screen keeps Start and Stop in view',
  {
    height: 480,
    library: library((profile) => {
      profile.limit = { kind: 'count', value: 100 };
      profile.delayMs = 3000;
    }),
  },
  async (p) => {
    const inside = async (id) => {
      const { y, height } = await p.page.locator('#' + id).boundingBox();
      return y >= 0 && y + height <= 480;
    };
    assert.ok((await inside('primary')) && (await inside('try')));
    await picture(p.page, 'small');
    await p.click('primary');
    await p.page.waitForSelector('#stop');
    assert.ok((await inside('primary')) && (await inside('stop')));
    await inspect(p.page, 'small');
    // Nothing in the settings can have the focus during a run, so the keyboard scrolls them.
    await p.page.keyboard.press('Shift+Tab');
    assert.equal(await p.focused(), 'configuration');
    await p.page.keyboard.press('End');
    await p.page.waitForFunction(() => document.querySelector('#configuration').scrollTop > 0);
    await p.phase('paused', 'slept');
    assert.equal(await p.focused(), 'configuration');
    await p.phase('ended', 'person');
    assert.equal(await p.page.evaluate(() => document.activeElement.localName), 'footer');
  },
);

scene('high contrast', { media: { forcedColors: 'active' } }, async (p) => {
  await picture(p.page, 'contrast');
  // Windows gives the colours, and axe looks at those of the page.
  await inspect(p.page, 'contrast', ['color-contrast']);
});

scene(
  'follows the colours of Windows until the person chooses',
  {
    library: library((_, all) => (all.theme = 'auto')),
    media: { colorScheme: 'light' },
  },
  async (p) => {
    const paper = () => p.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    assert.equal(await paper(), 'rgb(255, 255, 255)');
    await p.page.emulateMedia({ colorScheme: 'dark' });
    assert.equal(await paper(), 'rgb(19, 23, 33)');
  },
);

scene('opened during a run', { report: ['running', undefined, { actions: 40 }] }, async (p) => {
  assert.equal(await p.state(), 'En marcha');
  assert.equal(await p.count('stop'), 1);
  assert.equal(await p.text('stat-actions'), '40');
});

await play();
