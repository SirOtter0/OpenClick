import { browser } from 'wxt/browser';
import { toCps } from '../core/validate';
import { decodeProfile } from '../core/library';
import { getMacro, LIMITS, problem, requireThat } from '../core/model';
import type { ErrorCode, Profile } from '../core/model';
import { detect } from '../i18n/page';
import { translate } from '../i18n/strings';
import type { Key } from '../i18n/strings';
import { closeImporter, importPreferences, importProfile } from '../platform/browser';
import { btn, el, icon, identify } from './dom';

type Translate = (key: Key) => string;

function summary(p: Profile, t: Translate) {
  const track = p.mode === 'sequence' ? p.sequence : p.mode === 'macro' ? getMacro(p) : undefined;
  const targets = p.mode === 'macro' ? getMacro(p)?.targets : p.targets;
  const rows = el('dl');
  const row = (key: Key, value: string | number) =>
    rows.append(el('dt', '', t(key)), el('dd', '', String(value)));
  row('mode', t(p.mode));
  row('targets', targets?.length ?? 0);
  if (p.mode === 'click') {
    const cps = p.unit === 'cps';
    const rate = cps ? toCps(p.intervalMs) : p.intervalMs;
    row(cps ? 'speed' : 'interval', Number(rate.toPrecision(6)) + (cps ? ' CPS' : ' ms'));
    row('button', t(p.button));
    // Only the clicker uses a count or duration. Tracks have their own loops.
    if (p.limit.kind === 'infinite') row('limitLabel', t('unlimited'));
    else if (p.limit.kind === 'count') row('count', p.limit.value);
    else row('duration', p.limit.value + ' ms');
  } else {
    row('steps', track?.steps.length ?? 0);
    if (track) row('loops', track.loops || t('infinite'));
  }
  if (p.delayMs > 0) row('delay', p.delayMs + ' ms');
  row('macro', p.macros.length);
  return el(
    'section',
    'import-details',
    el('h2', '', icon('profiles', 21), el('bdi', '', p.name)),
    rows,
  );
}

// Use a dedicated extension tab. An action popup can disappear while the
// native picker is open, even before the file has been read or validated.
export async function startImport(root: HTMLElement) {
  let locale = detect('auto', browser.i18n.getUILanguage());
  const t: Translate = (key) => translate(locale, key);
  const title = el('h1');
  title.tabIndex = -1;
  const heading = (key: Key) => {
    title.textContent = t(key);
    document.title = 'OpenClick · ' + t(key);
    document.documentElement.lang = locale;
  };
  const error = identify('error', el('div', 'alert'));
  error.setAttribute('role', 'alert');
  error.hidden = true;
  const buttons = el('div', 'actions');
  const close = (label: Key) =>
    identify(
      'close-import',
      btn(
        t(label),
        () => {
          void closeImporter().catch((e) => fail(problem(e)));
        },
        'outline',
      ),
    );
  const fail = (code: ErrorCode) => {
    error.replaceChildren(
      icon('alert'),
      el('div', '', el('strong', '', t('importFailed')), t(code)),
    );
    error.hidden = false;
    document.title = 'OpenClick · ' + t('importFailed');
  };
  try {
    const preferences = await importPreferences();
    locale = preferences.locale;
    document.documentElement.dataset.theme = preferences.theme;
    const input = identify('file', el('input'));
    input.type = 'file';
    input.accept = '.json,application/json';
    input.hidden = true;
    const choose = identify(
      'choose-file',
      btn(t('chooseFile'), () => input.click(), 'primary', 'import'),
    );
    const chooseView = () => {
      heading('import');
      error.hidden = true;
      buttons.replaceChildren(choose, close('cancel'));
      root.replaceChildren(title, el('p', '', t('chooseFileHelp')), error, input, buttons);
      choose.disabled = false;
      choose.focus();
    };
    const review = (profile: Profile, text: string) => {
      heading('reviewImport');
      const confirm = identify(
        'confirm-import',
        btn(t('confirmImport'), () => void save(), 'primary', 'check'),
      );
      const other = identify('other-file', btn(t('otherFile'), chooseView, 'outline'));
      const cancel = close('cancel');
      const save = async () => {
        if (confirm.disabled) return;
        confirm.disabled = other.disabled = cancel.disabled = true;
        confirm.textContent = t('saving');
        try {
          await importProfile(preferences.revision, text);
          heading('imported');
          const done = close('close');
          buttons.replaceChildren(done);
          root.replaceChildren(title, el('p', '', t('importedHelp')), error, buttons);
          done.focus();
        } catch (e) {
          failedSave(problem(e));
        }
      };
      buttons.replaceChildren(confirm, other, cancel);
      root.replaceChildren(
        title,
        summary(profile, t),
        el('p', '', t('reviewImportHelp')),
        error,
        buttons,
      );
      title.focus();
    };
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file || choose.disabled) return;
      choose.disabled = true;
      error.hidden = true;
      try {
        requireThat(file.size <= LIMITS.fileBytes, 'oversize');
        const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
        review(decodeProfile(text), text);
      } catch (e) {
        fail(e instanceof TypeError ? 'invalid' : problem(e));
        choose.disabled = false;
        choose.focus();
      } finally {
        input.value = '';
      }
    };
    chooseView();
  } catch (e) {
    failedSave(problem(e));
  }

  function failedSave(code: ErrorCode) {
    heading('import');
    fail(code);
    const reload = btn(t('reload'), () => location.reload(), 'primary', 'reset');
    buttons.replaceChildren(reload, close('close'));
    root.replaceChildren(title, error, buttons);
    reload.focus();
  }
}
