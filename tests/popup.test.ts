// @vitest-environment jsdom
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { browser, env, reset } from './webextension';
import { library } from '../src/platform/browser';
import { coordinate } from '../src/platform/coordinator';
import { getActive, newProfile, newTarget, uid } from '../src/core/model';
import { Popup } from '../src/ui/popup';

vi.mock('wxt/browser', async () => ({ browser: (await import('./webextension')).browser }));
coordinate();
let app: Popup;
const settle = () => new Promise<void>((r) => setTimeout(r, 0));
function node<T extends HTMLElement = HTMLButtonElement>(selector: string): T {
  const item = document.querySelector<T>(selector);
  if (!item) throw Error('Control missing ' + selector);
  return item;
}
const click = async (selector: string) => {
  node(selector).click();
  await settle();
};
const type = async (selector: string, value: string) => {
  const field = node<HTMLInputElement>(selector);
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
  await settle();
};
const choose = async (selector: string, value: string) => {
  const sel = node<HTMLSelectElement>(selector);
  sel.value = value;
  sel.dispatchEvent(new Event('change'));
  await settle();
};
const tab = (id: string) => click('[data-option="' + id + '"]');
const submit = () => click('dialog button[type=submit]');
const back = () => click('header button:first-child');
const saved = () => getActive(env.data);
function mount() {
  const root = document.createElement('main');
  document.body.replaceChildren(root);
  app = new Popup(root);
  // jsdom provides the dialog DOM but lacks the two top-layer methods.
  // Native input and modal focus are exercised in the browser suite.
  const box = node<HTMLDialogElement>('dialog');
  box.showModal ??= () => {
    box.open = true;
  };
  box.close ??= () => {
    box.open = false;
  };
}
async function open() {
  mount();
  await app.start();
  await settle();
}
beforeEach(async () => {
  reset();
  vi.stubGlobal('__OPENCLICK_VERSION__', 'test');
  await open();
});
afterEach(() => {
  app.dispose();
  vi.unstubAllGlobals();
});

describe('popup, actual coordinator and simulated WebExtension transport', () => {
  it('changes speed, preserves unit precision and blocks invalid runs', async () => {
    expect(node<HTMLInputElement>('#speed').value).toBe('10');
    await type('#speed', '25');
    expect(saved().intervalMs).toBe(40);
    await tab('ms');
    expect(node<HTMLInputElement>('#speed').value).toBe('40');
    await click('#minus');
    expect(saved().intervalMs).toBe(39);
    await click('#plus');
    await tab('cps');
    await type('#speed', '0');
    await click('#primary');
    expect(env.frames.some((f) => f.action.op === 'start')).toBe(false);
    expect(saved().intervalMs).toBe(40);
    await type('#rate-slider', '300');
    expect(saved().intervalMs).toBe(1);
    expect(node('#speed').getAttribute('aria-invalid')).not.toBe('true');
    expect(node<HTMLInputElement>('#speed').value).toBe('1000');
    await type('#speed', '2.5');
    expect(saved().intervalMs).toBe(400);
  });
  it('steps through slow rates one leading digit at a time', async () => {
    const press = async (id: string, count: number) => {
      const seen: string[] = [];
      while (seen.length < count) {
        await click(id);
        seen.push(node<HTMLInputElement>('#speed').value);
      }
      return seen;
    };
    await type('#speed', '2.5');
    expect(await press('#minus', 4)).toEqual(['1.5', '1', '0.9', '0.8']);
    expect(await press('#plus', 4)).toEqual(['0.9', '1', '2', '3']);
    await type('#speed', '0.15');
    expect(await press('#minus', 3)).toEqual(['0.1', '0.09', '0.08']);
    expect(await press('#plus', 3)).toEqual(['0.09', '0.1', '0.2']);
  });
  it('names the group of modes and never splits a character of a copied name', async () => {
    expect(node('.tabs').getAttribute('aria-label')).toBe('Mode');
    app.edit(() => {
      app.profile.name = 'x'.repeat(48) + '\u{1f600} end';
    });
    await click('#profiles');
    await click('fieldset .grid button:nth-child(2)');
    await submit();
    expect(env.data.profiles).toHaveLength(2);
    expect(saved().name).toBe('x'.repeat(48) + ' · Copy');
  });
  it('saves count, duration and delay, then starts, pauses, resumes and stops', async () => {
    await choose('#button', 'middle');
    await choose('#limit', 'count');
    await type('#limit-value', '11');
    expect(saved().limit).toEqual({ kind: 'count', value: 11 });
    await choose('#limit', 'duration');
    await type('#limit-value', '555');
    await click('#settings');
    await type('#delay', '120');
    await choose('#default-pick', 'element');
    await click('#markers');
    await back();
    expect(saved()).toMatchObject({
      delayMs: 120,
      pick: 'element',
      markers: false,
      limit: { kind: 'duration', value: 555 },
      button: 'middle',
    });
    await type('#delay-main', '60');
    await click('#primary');
    expect(app.busy).toBe(true);
    expect(node<HTMLFieldSetElement>('fieldset').disabled).toBe(true);
    await click('#primary');
    expect(app.statusKey).toBe('PAUSED');
    await click('#primary');
    expect(app.statusKey).toBe('RUNNING');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();
    expect(app.statusKey).toBe('IDLE');
    await click('#statistics');
    expect(document.querySelectorAll('.detail')).toHaveLength(12);
    await click('section button');
    expect(env.frames.at(-1)?.action.op).toBe('reset');
  });
  it('keeps preferences, localized help and command settings after a reopen', async () => {
    await click('#settings');
    await choose('#language', 'ca');
    await choose('#theme', 'dark');
    await click('.links .nav:nth-child(3)');
    expect(document.body.textContent).toContain('Fast. Free. Open Source.');
    await click('section .nav');
    expect(document.body.textContent).toContain('Alt+Shift+K');
    expect(document.querySelectorAll('.detail-list .detail kbd')).toHaveLength(5);
    expect(node('.detail-list .detail:last-child kbd').textContent).toBe('Esc');
    expect(node('.detail-list .detail:last-child').textContent).toContain('Atura a la pàgina');
    await click('section .primary');
    expect(browser.tabs.create).toHaveBeenCalledOnce();
    app.dispose();
    await open();
    expect(document.documentElement.lang).toBe('ca');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(node('#primary').textContent).toContain('Inicia');
  });
  it('manages profiles, preserves harmless names as plain text, and restores defaults', async () => {
    await click('#profiles');
    await click('#new-profile');
    await type('dialog input', '<b>Example</b>');
    await submit();
    expect(saved().name).toBe('<b>Example</b>');
    expect(document.querySelector('button.profile b')).toBeNull();
    await click('fieldset .grid button:first-child');
    await type('dialog input', 'Updated');
    await submit();
    expect(saved().name).toBe('Updated');
    await click('fieldset .grid button:nth-child(2)');
    await submit();
    expect(env.data.profiles).toHaveLength(3);
    expect(saved().name).toContain('Updated');
    await back();
    await type('#speed', '22');
    await click('#profiles');
    await click('.grid:last-of-type button:first-child');
    await submit();
    expect(saved().intervalMs).toBe(100);
    await click('.grid:last-of-type button:nth-child(2)');
    await submit();
    expect(env.data.profiles).toHaveLength(2);
    await click('.profile-list .profile:nth-child(2)');
    expect(saved().name).toBe('Updated');
  });
  it('edits points, timings, target order and removes linked steps', async () => {
    app.edit(() => {
      app.profile.targets.push(newTarget({ kind: 'point', x: 10, y: 15 }));
    });
    await settle();
    await click('#targets');
    await click('#up-2');
    await click('#edit-1');
    await type('#x', '25');
    await type('#y', '30');
    await choose('#timing', 'custom');
    await type('#edit-ms', '15');
    await choose('#edit-button', 'right');
    await submit();
    expect(saved().targets[0]).toMatchObject({
      spec: { x: 25, y: 30 },
      button: 'right',
      intervalMs: 15,
    });
    await back();
    await tab('sequence');
    expect(node('#primary').disabled).toBe(true);
    await click('#add-click');
    await type('#repeat-step', '4');
    await submit();
    expect(saved().sequence.steps[0]).toMatchObject({ kind: 'click', repeat: 4 });
    await click('#add-wait');
    await type('#wait', '220');
    await submit();
    await click('#up-2');
    await click('#edit-1');
    await type('#wait', '310');
    await submit();
    await choose('#loops', 'times');
    await type('#loop-count', '5');
    expect(saved().sequence).toMatchObject({
      loops: 5,
      steps: [{ kind: 'wait', ms: 310 }, { repeat: 4 }],
    });
    await choose('#loops', 'infinite');
    expect(saved().sequence.loops).toBe(0);
    await click('.track .row .outline');
    await click('.list-row .delete');
    await submit();
    expect(saved().sequence.steps).toEqual([{ kind: 'wait', ms: 310 }]);
    await back();
    expect(node('#primary').disabled).toBe(true);
    await click('.list-row .delete');
    expect(saved().sequence.steps).toEqual([]);
  });
  it('keeps long edits and moved rows visible without rendering a full imported track', async () => {
    app.edit(() => {
      app.profile.mode = 'sequence';
      app.profile.sequence.steps = Array.from({ length: 2000 }, (_, i) => ({
        kind: 'wait',
        ms: i + 1,
      }));
    });
    await settle();
    expect(document.querySelectorAll('.list-row')).toHaveLength(50);
    expect(document.querySelectorAll('#list-range option')).toHaveLength(40);
    await choose('#list-range', '1950');
    await click('#edit-2000');
    await type('#wait', '4321');
    await submit();
    expect(saved().sequence.steps[1999]).toMatchObject({ ms: 4321 });
    expect(node('#edit-2000').textContent).toContain('4321');
    expect(document.querySelectorAll('.list-row')).toHaveLength(50);
    await click('#up-1951');
    expect(node('#edit-1950').textContent).toContain('1951');
    expect(document.activeElement?.id).toBe('up-1950');
    await click('#down-1950');
    expect(node('#edit-1951').textContent).toContain('1951');
    expect(document.activeElement?.id).toBe('down-1951');
  });
  it('keeps independent ranges for targets and steps and clamps the last target page', async () => {
    app.edit(() => {
      for (let i = 0; i < 50; i++)
        app.profile.targets.push(newTarget({ kind: 'point', x: i + 1, y: 5 }));
    });
    await settle();
    await click('#targets');
    await choose('#list-range', '50');
    expect(document.querySelectorAll('.list-row')).toHaveLength(1);
    expect(node('#edit-51').textContent).toContain('X 50');
    await click('.list-row .delete');
    await submit();
    expect(document.querySelector('#list-range')).toBeNull();
    expect(document.querySelectorAll('.list-row')).toHaveLength(50);
    expect(saved().targets).toHaveLength(50);
    await click('#add-target');
    await click('#pick-cursor');
    expect(node('#edit-51').textContent).toContain('Follow cursor');
    await back();
    await tab('sequence');
    expect(document.querySelector('#list-range')).toBeNull();
  });
  it('offers cancel while recording and only enables save after an accepted click', async () => {
    app.dispose();
    env.status.tool = 'record';
    await open();
    expect(node('#finish-recording').disabled).toBe(true);
    expect(node('footer .solid-danger').disabled).toBe(false);
    env.status.recorded = 1;
    app.dispose();
    await open();
    expect(node('#finish-recording').disabled).toBe(false);
    await click('#finish-recording');
    expect(env.frames.at(-1)?.action.op).toBe('finish');
  });
  it('switches between macro and sequence targets and edits a macro without changing the base track', async () => {
    const target = newTarget({ kind: 'point', x: 9, y: 11 });
    const id = uid();
    app.edit(() => {
      app.profile.macros.push({
        id,
        name: 'M',
        targets: [target],
        steps: [
          { kind: 'click', targetId: target.id, repeat: 1, button: 'left', intervalMs: null },
        ],
        loops: 1,
      });
      app.profile.macroId = id;
    });
    await settle();
    await tab('macro');
    await click('#edit-1');
    await type('#repeat-step', '7');
    await submit();
    await click('.track .row button:first-of-type');
    await type('dialog input', 'Edited macro');
    await submit();
    expect(saved().macros[0]).toMatchObject({ name: 'Edited macro', steps: [{ repeat: 7 }] });
    expect(saved().sequence.steps).toHaveLength(0);
    await click('#primary');
    const start = env.frames.at(-1)?.action;
    if (start?.op !== 'start') throw Error('macro not started');
    expect(start.profile.targets).toHaveLength(0);
    expect(start.profile.macros[0]?.targets).toEqual([target]);
    await click('#stop');
    await click('.track .row .delete');
    await submit();
    expect(saved().macros).toHaveLength(0);
    expect(node('#primary').disabled).toBe(true);
    expect(node('#record').disabled).toBe(false);
  });
  it('hands off the last valid edit even if the popup is disposed while saving a previous one', async () => {
    let release: () => void = () => {
      throw Error('read pending');
    };
    const blocked = new Promise<{ library: typeof env.data }>((resolve) => {
      release = () => resolve({ library: structuredClone(env.data) });
    });
    browser.storage.local.get.mockReturnValueOnce(blocked);
    app.edit(() => {
      app.profile.mode = 'macro';
    });
    await settle();
    app.edit(() => {
      app.profile.mode = 'sequence';
    });
    app.edit(() => {
      app.profile.mode = 'click';
      app.profile.intervalMs = 25;
    });
    app.dispose();
    // The following load is already queued before the blocked write can finish.
    const loaded = library({ type: 'load' });
    release();
    const latest = await loaded;
    expect(getActive(latest)).toMatchObject({ mode: 'click', intervalMs: 25 });
    expect(latest.revision).toBe(2);
    expect(browser.storage.local.set).toHaveBeenCalledTimes(2);
    expect(env.frames.some((f) => f.action.op === 'start')).toBe(false);
  });
  it('waits for the last submitted edit before starting playback', async () => {
    app.edit(() => {
      app.profile.intervalMs = 100;
    });
    app.edit(() => {
      app.profile.intervalMs = 25;
    });
    app.act({ op: 'start' });
    await settle();
    const runs = env.frames.filter((f) => f.action.op === 'start');
    expect(runs).toHaveLength(1);
    expect(runs[0]?.action).toMatchObject({ profile: { intervalMs: 25 } });
    expect(app.data.revision).toBe(env.data.revision);
  });
  it('refuses stale starts and recovers after reloading the library', async () => {
    env.data.revision++;
    await click('#primary');
    expect(app.statusKey).toBe('IDLE');
    expect(node('.alert').hidden).toBe(false);
    expect(node('.alert button').textContent).toMatch(/Reload/i);
    app.dispose();
    await open();
    await click('#primary');
    expect(app.statusKey).toBe('RUNNING');
  });
  it('opens the local review tab from the action and dismisses the Firefox popup', async () => {
    const close = vi.spyOn(window, 'close').mockImplementation(() => {});
    browser.tabs.getCurrent.mockResolvedValueOnce(undefined);
    await click('#profiles');
    await click('#import');
    expect(browser.tabs.create).toHaveBeenCalledExactlyOnceWith({
      url: browser.runtime.getURL('/import.html'),
    });
    expect(close).toHaveBeenCalledOnce();
    expect(env.frames.some((f) => f.action.op === 'start')).toBe(false);
    expect(env.data.revision).toBe(0);
  });
  it('keeps profiles available on restricted tabs and disables page actions', async () => {
    app.dispose();
    env.installed = false;
    browser.scripting.executeScript.mockRejectedValueOnce(Error('restricted'));
    await open();
    expect(node('#primary').disabled).toBe(true);
    expect(node('.alert').hidden).toBe(false);
    await click('#pick');
    expect(node('#pick-point').disabled).toBe(true);
    expect(node('#pick-element').disabled).toBe(true);
    await click('#pick-cursor');
    await click('#profiles');
    expect(node('#new-profile').disabled).toBe(false);
  });
  it('only offers the opt-in for one fixed point and requires a separate confirmation', async () => {
    expect(document.querySelector('#background')).toBeNull();
    app.edit(() => {
      app.profile.targets = [newTarget({ kind: 'point', x: 10, y: 15 })];
    });
    await settle();
    await click('#background');
    expect(document.querySelector('dialog')?.textContent).toContain('Alt+Shift+S');
    await click('dialog button:first-child');
    expect(env.frames.some((f) => f.action.op === 'background')).toBe(false);
    await click('#background');
    await submit();
    expect(env.status.backgroundId).toBeTruthy();
    expect(node('#run-info').textContent).toContain('Across tabs');
    expect(document.querySelector('#background')).toBeNull();
    await click('#stop');
    expect(env.status.stats.state).toBe('IDLE');
    expect(saved()).not.toHaveProperty('background');
    app.edit(() => {
      app.profile.targets.push(newTarget({ kind: 'point', x: 44, y: 28 }));
    });
    await settle();
    expect(document.querySelector('#background')).toBeNull();
  });
  it('shows only live stats and the scoped stop in another tab', async () => {
    app.edit(() => {
      app.profile.targets = [newTarget({ kind: 'point', x: 10, y: 15 })];
    });
    await settle();
    await click('#background');
    await submit();
    const runId = env.status.backgroundId;
    app.dispose();
    env.active = 13;
    await open();
    expect(node('.remote').textContent).toContain('another tab');
    expect(document.querySelector('#primary')).toBeNull();
    expect(document.querySelector('#settings')).toBeNull();
    expect(document.querySelector('#speed')).toBeNull();
    expect(node('#stat-actions').textContent).toBe('0');
    await click('#stop');
    expect(env.frames.at(-1)?.action).toEqual({ op: 'stopBackground', runId });
    expect(env.session).toEqual({});
    expect(document.querySelector('#stop')).toBeNull();
    expect(node('.remote').textContent).toContain('Session ended');
  });
  it('does not open a confirmation or start a run with invalid live fields', async () => {
    app.edit(() => {
      app.profile.targets = [newTarget({ kind: 'point', x: 10, y: 15 })];
    });
    await settle();
    await type('#speed', '0');
    await click('#background');
    expect(document.querySelector('dialog[open]')).toBeNull();
    expect(env.frames.some((f) => f.action.op === 'background')).toBe(false);
  });
  it('still offers the remote stop if a library read fails', async () => {
    app.edit(() => {
      app.profile.targets = [newTarget({ kind: 'point', x: 10, y: 15 })];
    });
    await settle();
    await click('#background');
    await submit();
    app.dispose();
    env.active = 15;
    browser.storage.local.get.mockRejectedValueOnce(Error('storage offline'));
    await open();
    expect(node('.remote').textContent).toContain('another tab');
    await click('#stop');
    expect(env.session).toEqual({});
    expect(env.status.stats.state).toBe('IDLE');
  });
});

describe('a page that does not answer', () => {
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  beforeEach(() => {
    app.dispose();
    vi.useFakeTimers();
  });
  afterEach(async () => {
    // The coordinator outlives a popup. Let its last waits end.
    app.dispose();
    await pass(10_000);
    vi.useRealTimers();
  });
  async function openBlocked(ms: number) {
    env.blocked = true;
    mount();
    void app.start();
    await pass(ms);
  }

  it('shows the saved settings at once, then explains the wait and reconnects alone', async () => {
    getActive(env.data).intervalMs = 40;
    await openBlocked(500);
    expect(node<HTMLInputElement>('#speed').value).toBe('25');
    expect(node('.state').textContent).toBe('Connecting');
    expect(node('.alert').hidden).toBe(true);
    expect(node('#primary').disabled).toBe(true);
    expect(node('#stop').disabled).toBe(false);
    await pass(3000);
    expect(node('.alert').hidden).toBe(false);
    expect(node('.alert').textContent).toContain('not responding');
    expect(node('#primary').disabled).toBe(true);
    // An unchanged problem must not repeat its announcement or lose the focus.
    const alert = node('.alert span');
    node('#stop').focus();
    const announced = alert.firstChild;
    await pass(8000);
    expect(node('.alert span').firstChild).toBe(announced);
    expect(document.activeElement?.id).toBe('stop');
    env.blocked = false;
    await pass(5000);
    expect(node('.alert').hidden).toBe(true);
    expect(node('.state').textContent).toBe('Idle');
    expect(node('#primary').disabled).toBe(false);
  });
  it('sends the emergency stop before it knows the document of the page', async () => {
    await openBlocked(300);
    node('#stop').click();
    await pass(10);
    expect(env.frames.at(-1)).toMatchObject({ documentId: null, action: { op: 'stop' } });
    env.status.stats.state = 'RUNNING';
    env.blocked = false;
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await pass(5000);
    expect(env.status.stats.state).toBe('IDLE');
    expect(node('#primary').disabled).toBe(false);
  });
  it('leaves Escape to the browser until the saved settings are known', async () => {
    env.blocked = true;
    mount();
    void app.start();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await pass(300);
    expect(env.frames.some((frame) => frame.action.op === 'stop')).toBe(false);
    expect(node('#profiles')).toBeTruthy();
  });
  it('offers Stop as soon as a start gets no reply', async () => {
    mount();
    await Promise.all([app.start(), pass(300)]);
    env.blocked = true;
    node('#primary').click();
    await pass(3000);
    expect(node('.alert').textContent).toContain('not responding');
    expect(node('#stop').disabled).toBe(false);
    env.blocked = false;
    await pass(5000);
    expect(node('.alert').hidden).toBe(true);
  });
  it('keeps the last known run and its stop when an open page gets stuck', async () => {
    mount();
    await Promise.all([app.start(), pass(300)]);
    node('#primary').click();
    await pass(10);
    expect(app.statusKey).toBe('RUNNING');
    env.blocked = true;
    await pass(5000);
    expect(node('.alert').textContent).toContain('not responding');
    expect(app.statusKey).toBe('RUNNING');
    expect(node('#primary').disabled).toBe(true);
    node('#stop').click();
    await pass(10);
    expect(env.frames.at(-1)?.action.op).toBe('stop');
    env.blocked = false;
    node('#stop').click();
    await pass(5000);
    expect(app.statusKey).toBe('IDLE');
    expect(node('.alert').hidden).toBe(true);
  });
  it('shows a blocked run of another tab with a working stop', async () => {
    getActive(env.data).targets = [newTarget({ kind: 'point', x: 10, y: 15 })];
    mount();
    await Promise.all([app.start(), pass(300)]);
    app.act({ op: 'background' });
    await pass(10);
    const runId = env.status.backgroundId;
    expect(runId).toBeTruthy();
    app.dispose();
    env.active = 13;
    await openBlocked(4000);
    expect(node('.remote').textContent).toContain('another tab');
    expect(node('.alert').textContent).toContain('not responding');
    expect(document.querySelector('#primary')).toBeNull();
    node('#stop').click();
    await pass(10);
    expect(env.frames.at(-1)?.action).toEqual({ op: 'stopBackground', runId });
    expect(node('.remote').textContent).not.toContain('Session ended');
    env.blocked = false;
    await pass(5000);
    node('#stop').click();
    await pass(10);
    expect(env.session).toEqual({});
    expect(node('.remote').textContent).toContain('Session ended');
  });
  it('asks to reopen when the document was still loading', async () => {
    env.installed = false;
    browser.scripting.executeScript.mockRejectedValueOnce(Error('no access yet'));
    browser.tabs.query.mockResolvedValue([{ id: 8, status: 'loading' }]);
    try {
      mount();
      await Promise.all([app.start(), pass(300)]);
      expect(node('.alert').textContent).toContain('still loading');
      expect(node('.alert').textContent).not.toMatch(/Reload/);
      expect(node('#primary').disabled).toBe(true);
    } finally {
      browser.tabs.query.mockImplementation(async () => [{ id: env.active }]);
    }
  });
});

describe('problems that are not damaged data', () => {
  it('keeps the settings and offers no reset when the tab cannot be identified', async () => {
    app.dispose();
    browser.tabs.query.mockResolvedValueOnce([]);
    await open();
    expect(node('#primary').disabled).toBe(true);
    expect(node('.alert').hidden).toBe(false);
    expect(document.querySelector('#reset-data')).toBeNull();
    await click('#profiles');
    expect(node('#new-profile').disabled).toBe(false);
  });
  it('offers only a reload while the storage is unavailable', async () => {
    app.dispose();
    browser.storage.local.get.mockRejectedValueOnce(Error('offline'));
    await open();
    expect(document.body.textContent).toContain('Local storage is unavailable');
    expect(document.body.textContent).not.toContain('Resetting removes');
    expect(document.querySelector('#reset-data')).toBeNull();
    expect(node('.primary').textContent).toContain('Reload');
  });
  it('saves a copy of damaged data before a confirmed reset', async () => {
    app.dispose();
    const damaged = { ...env.data, schema: 7, note: 'kept' };
    env.data = damaged as unknown as typeof env.data;
    const files: Blob[] = [];
    vi.stubGlobal(
      'URL',
      Object.assign(URL, {
        createObjectURL: (blob: Blob) => 'blob:' + files.push(blob),
        revokeObjectURL: () => {},
      }),
    );
    await open();
    expect(document.body.textContent).toContain('Unsupported data version');
    const link = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await click('#save-copy');
    expect(link).toHaveBeenCalledOnce();
    expect(JSON.parse((await files[0]?.text()) ?? '')).toEqual(damaged);
    link.mockRestore();
    // Esc belongs to the browser here. It must not draw an editor on top.
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await settle();
    expect(document.querySelector('#primary')).toBeNull();
    await click('#reset-data');
    expect(env.data).toEqual(damaged);
    await submit();
    expect(env.data).toMatchObject({ schema: 1, revision: 0 });
    await vi.waitFor(() => expect(node('#primary').disabled).toBe(false));
  });
});

describe('keyboard position', () => {
  it('survives a state change found by polling', async () => {
    vi.useFakeTimers();
    try {
      app.dispose();
      mount();
      await Promise.all([app.start(), vi.advanceTimersByTimeAsync(300)]);
      node('#statistics').focus();
      env.status.stats.state = 'RUNNING';
      await vi.advanceTimersByTimeAsync(1500);
      expect(app.statusKey).toBe('RUNNING');
      expect(document.activeElement?.id).toBe('statistics');
    } finally {
      vi.useRealTimers();
    }
  });
  it('moves next to the controls, never onto Start, when Stop becomes unavailable', async () => {
    await click('#primary');
    node('#stop').focus();
    await click('#stop');
    expect(node('#stop').disabled).toBe(true);
    expect(document.activeElement).toBe(node('footer'));
  });
  it('presses a button once while Enter is held, except to change the speed', async () => {
    const hold = (selector: string, repeat = true, key = 'Enter') => {
      const e = new KeyboardEvent('keydown', { key, repeat, bubbles: true, cancelable: true });
      node(selector).dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(hold('#primary', false)).toBe(false);
    expect(hold('#primary')).toBe(true);
    expect(hold('#primary', true, 'Tab')).toBe(false);
    expect([hold('#plus'), hold('#minus')]).toEqual([false, false]);
    await click('#profiles');
    await click('.scroll .primary');
    expect(hold('dialog button')).toBe(true);
  });
  it('tells apart controls that share their words', async () => {
    app.edit(() => {
      for (const name of ['Twin', 'import', 'Twin']) app.data.profiles.push(newProfile(name));
    });
    await click('#profiles');
    const last = () => node('.profile:last-child');
    last().focus();
    await click('.profile:last-child');
    expect(last().getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(last());
    node('#import').focus();
    app.draw(true);
    expect(document.activeElement?.id).toBe('import');
  });
  it('returns to the opener of a dialog and to the row after a deleted step', async () => {
    await tab('sequence');
    for (const ms of ['100', '200', '300']) {
      node('#add-wait').focus();
      await click('#add-wait');
      node('#wait').focus();
      await type('#wait', ms);
      await submit();
      expect(document.activeElement?.id).toBe('add-wait');
    }
    const remove = (row: number) => {
      const button = node('.list-row:nth-child(' + row + ') .delete');
      button.focus();
      button.click();
      return settle();
    };
    await remove(2);
    expect(document.activeElement?.id).toBe('edit-2');
    expect(node('#edit-2').textContent).toContain('300');
    await remove(2);
    expect(document.activeElement?.id).toBe('edit-1');
    await remove(1);
    expect(document.activeElement?.id).toBe('add-click');
  });
});
