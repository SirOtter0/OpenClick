import { LIMITS } from '../../../src/core/model';
import {
  btn,
  el,
  formField,
  grid,
  hint,
  identify,
  nav,
  numeric,
  select,
  textInput,
} from '../../../src/ui/dom';
import type { App } from './app';
import type { Which } from './bridge';
import { namesOf, pressed } from './keys';

export function settings(app: App) {
  const { library, profile, t } = app;
  const language = select<typeof library.language>(
    'language',
    t('language'),
    library.language,
    [
      ['auto', t('auto')],
      ['en', 'English'],
      ['es', 'Español'],
      ['ca', 'Català'],
    ],
    (value) =>
      app.edit(() => {
        library.language = value;
      }),
  );
  const theme = select<typeof library.theme>(
    'theme',
    t('theme'),
    library.theme,
    [
      ['auto', t('auto')],
      ['light', t('light')],
      ['dark', t('dark')],
    ],
    (value) =>
      app.edit(() => {
        library.theme = value;
      }),
  );
  const delay = app.number(
    numeric('delay', t('delay'), profile.delayMs, 0, LIMITS.interval),
    (value) => {
      profile.delayMs = value;
    },
  );
  return el(
    'section',
    'scroll stack padded',
    grid(formField(t('language'), language), formField(t('theme'), theme)),
    app.fields(
      'stack',
      formField(t('delay') + ' · ms', delay),
      el(
        'div',
        'stack tight',
        el('h2', '', t('shortcuts')),
        el('div', 'links', shortcut(app, 'stop'), shortcut(app, 'toggle')),
        taken(app, 'stop'),
        taken(app, 'toggle'),
        hint(t('keys.help')),
      ),
    ),
    el(
      'div',
      'links',
      nav(t('profiles'), () => app.go('profiles'), 'profiles', String(library.profiles.length)),
      identify(
        'help',
        nav(t('help'), () => app.go('help'), 'help'),
      ),
    ),
    el('p', 'version', 'OpenClick v' + app.version + ' · MIT'),
  );
}

function shortcut(app: App, which: Which) {
  const { locale, t } = app;
  const keys = app.library.keys[which];
  const names = keys ? namesOf(locale, keys) : t('unassigned');
  const symbol = which === 'stop' ? 'stop' : 'play';
  return identify(
    'keys-' + which,
    nav(t(which), () => press(app, which), symbol, names),
  );
}
function taken(app: App, which: Which) {
  const { library, locale, t } = app;
  const keys = library.keys[which];
  if (!keys || !app.taken.includes(which)) return false;
  const word = which === 'stop' ? 'taken' : 'taken.toggle';
  return identify('taken-' + which, el('p', 'line warn', t(word, { keys: namesOf(locale, keys) })));
}

/** The person presses the new keys. Meanwhile the old ones do nothing. */
function press(app: App, which: Which) {
  const { library, locale, t } = app;
  const other = library.keys[which === 'stop' ? 'toggle' : 'stop'];
  const input = identify('new-keys', textInput(t('keys.new'), ''));
  input.readOnly = true;
  const told = hint(t('keys.press'));
  told.setAttribute('role', 'status');
  let keys = '';
  const take = (press: NonNullable<ReturnType<typeof pressed>>) => {
    keys = 'keys' in press && press.keys !== other ? press.keys : '';
    const names = keys && namesOf(locale, keys);
    input.value = names;
    if (names) return t('keys.good', { keys: names });
    return t('wrong' in press ? press.wrong : 'keys.same');
  };
  input.addEventListener('keydown', (event) => {
    const press = pressed(event);
    if (!press) return;
    event.preventDefault();
    told.textContent = take(press);
    app.permit(keys !== '');
  });
  const none = btn(
    t('keys.none'),
    () => {
      app.close();
      app.shortcut(which, null);
    },
    'outline',
  );
  app.modal({
    title: t(which),
    body: el('div', 'stack tight', formField(t('keys.new'), input), told),
    more: which === 'toggle' && library.keys.toggle !== null && identify('no-keys', none),
    submit: () => app.shortcut(which, keys),
    closed: () => app.listen(false),
  });
  app.listen(true);
  app.permit(false);
  input.focus();
}
