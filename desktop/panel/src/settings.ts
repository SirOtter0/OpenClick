// What is not needed every day, as sentences and as three ways to other screens.
import { LIMITS } from '../../../src/core/model';
import { btn, el, identify, label, numeric, rounded, textInput } from '../../../src/ui/dom';
import type { App } from './app';
import type { Which } from './bridge';
import { namesOf, pressed } from './keys';
import { choice, door, line, lock, measured, phrase, quiet, words } from './parts';
import type { Page } from './parts';
import { nameOfProfile } from './profiles';
import { counted, number } from './words';

const languages = { en: 'English', es: 'español', ca: 'català' };

export function settings(app: App): Page {
  const { library, profile, t, locale, busy } = app;
  const language = choice<typeof library.language>({
    id: 'language',
    title: t('language'),
    value: library.language,
    options: ['auto', 'en', 'es', 'ca'],
    say: (one) =>
      t('set.language', { language: one === 'auto' ? t('set.system') : languages[one] }),
    run: (value) =>
      app.edit(() => {
        library.language = value;
      }),
  });
  const theme = choice<typeof library.theme>({
    id: 'theme',
    title: t('theme'),
    value: library.theme,
    options: ['auto', 'light', 'dark'],
    say: (theme) => t(`colors.${theme}`),
    run: (value) =>
      app.edit(() => {
        library.theme = value;
      }),
  });
  const seconds = () => profile.delayMs / 1000;
  const delay = numeric('delay', t('delay'), rounded(seconds()), 0, LIMITS.interval / 1000, 'any');
  app.number(delay, (value) => {
    profile.delayMs = Math.round(value * 1000);
  });
  return {
    body: [
      el(
        'div',
        'say small',
        shortcut(app, 'stop'),
        taken(app, 'stop'),
        shortcut(app, 'toggle'),
        taken(app, 'toggle'),
        lock(line(measured(delay, () => counted(locale, 'set.delay', seconds()))), busy),
        line(language),
        line(theme),
      ),
      door(
        'targets',
        t('targets'),
        () => app.go('targets'),
        number(locale, profile.targets.length),
      ),
      door('profiles', t('profiles'), () => app.go('profiles'), nameOfProfile(app, profile)),
      door('help', t('help'), () => app.go('help')),
      el('p', 'note', t('set.about', { version: app.version })),
    ],
  };
}

function shortcut(app: App, which: Which) {
  const { locale, t, busy } = app;
  const keys = app.library.keys[which];
  const names = keys ? namesOf(locale, keys) : t('set.none');
  const button = btn('', () => press(app, which), 'keys');
  button.append(words(names));
  // Alone, the keys do not say what they do.
  label(button, t(`set.${which}`, { keys: names }));
  if (!keys) button.classList.add('none');
  return lock(
    line(...phrase(t(`set.${which}`), { keys: identify('keys-' + which, button) })),
    busy,
  );
}
function taken(app: App, which: Which) {
  const { library, locale, t } = app;
  const keys = library.keys[which];
  if (!keys || !app.taken.includes(which)) return false;
  const word = which === 'stop' ? 'taken' : 'taken.toggle';
  return identify('taken-' + which, el('p', 'told', t(word, { keys: namesOf(locale, keys) })));
}

/** The person presses the new keys. Meanwhile the old ones do nothing. */
function press(app: App, which: Which) {
  const { library, locale, t } = app;
  const other = library.keys[which === 'stop' ? 'toggle' : 'stop'];
  const input = identify('new-keys', textInput(t('keys.new'), ''));
  input.readOnly = true;
  const told = el('p', '', t('keys.press'));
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
  const none = quiet('no-keys', t('keys.none'), () => {
    app.close();
    app.shortcut(which, null);
  });
  app.modal({
    title: t(which),
    body: el('div', '', el('label', 'field', t('keys.new'), input), told),
    more: which === 'toggle' && library.keys.toggle !== null && none,
    submit: () => app.shortcut(which, keys),
    closed: () => app.listen(false),
  });
  app.listen(true);
  app.permit(false);
  input.focus();
}
