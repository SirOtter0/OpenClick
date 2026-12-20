// @vitest-environment jsdom
import { beforeEach, afterEach, describe, it, expect, vi } from 'vitest';
import { browser, env, reset } from './webextension';
import { library } from '../src/platform/browser';
import { coordinate } from '../src/platform/coordinator';
import { getActive, newTarget, uid } from '../src/core/model';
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
async function open() {
  const mount = document.createElement('main');
  document.body.replaceChildren(mount);
  app = new Popup(mount);
  // jsdom provides the dialog DOM but lacks the two top-layer methods.
  // Native input and modal focus are exercised in the browser suite.
  const box = node<HTMLDialogElement>('dialog');
  box.showModal ??= () => {
    box.open = true;
  };
  box.close ??= () => {
    box.open = false;
  };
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
