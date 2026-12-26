// What is not needed every day: a picture, a name and its control in each row.
import { LIMITS } from '../../../src/core/model';
import { el, identify, numeric, rounded, textInput } from '../../../src/ui/dom';
import type { App } from './app';
import type { Which } from './bridge';
import { namesOf, pressed } from './keys';
import { caps, door, item, lock, names, pictures, round, stepper } from './parts';
import type { Page } from './parts';
import { picture } from './pictures';
import type { Picture } from './pictures';
import { nameOfProfile } from './profiles';
import { number } from './words';

export function settings(app: App): Page {
  const { library, profile, t, locale, busy } = app;
  const languages = [
    ['auto', t('language.auto')],
    ['en', 'English'],
    ['es', 'español'],
    ['ca', 'català'],
  ] as const;
  const language = names<typeof library.language>(
    'language',
    t('language'),
    library.language,
    languages,
    (value) =>
      app.edit(() => {
        library.language = value;
      }),
  );
  const theme = pictures<typeof library.theme>(
    'theme',
    t('theme'),
    library.theme,
    [
      { value: 'auto', title: t('auto'), art: picture('auto', 21) },
      { value: 'light', title: t('light'), art: picture('sun', 21) },
      { value: 'dark', title: t('dark'), art: picture('moon', 21) },
    ],
    (value) =>
      app.edit(() => {
        library.theme = value;
      }),
  );
  const seconds = rounded(profile.delayMs / 1000);
  const delay = numeric('delay', t('delay'), seconds, 0, LIMITS.interval / 1000, 'any');
  app.number(delay, (value) => {
    profile.delayMs = Math.round(value * 1000);
  });
  const wait = stepper(delay, [t('decrease'), t('increase')], { least: 1, unit: 's' });
  const to = (screen: 'targets' | 'profiles' | 'help', art: Picture, detail = '') =>
    door(
      screen,
      picture(art),
      t(screen),
      () => app.go(screen),
      el('span', 'detail long', detail),
      picture('next', 18),
    );
  return {
    body: [
      shortcut(app, 'stop'),
      taken(app, 'stop'),
      shortcut(app, 'toggle'),
      taken(app, 'toggle'),
      lock(item(picture('glass'), t('delay'), wait), busy),
      item(picture('sun'), t('theme'), theme),
      item(picture('globe'), t('language'), language),
      to('targets', 'aim', number(locale, profile.targets.length)),
      to('profiles', 'mark', nameOfProfile(app, profile)),
      to('help', 'help'),
      el('p', 'note', t('about', { version: app.version })),
    ],
  };
}

/** What the second shortcut does depends on what gets the clicks. */
const nameOfKeys = ({ t, profile }: App, which: Which) =>
  t(which === 'toggle' && profile.at === 'pointer' ? 'toggle.pointer' : which);

function shortcut(app: App, which: Which) {
  const { locale, t, busy, library } = app;
  const keys = library.keys[which];
  const title = nameOfKeys(app, which);
  const run = () => press(app, which);
  const shown = keys ? caps(locale, keys) : el('span', 'detail', t('keys.add'));
  const button = door(
    'keys-' + which,
    picture(which === 'stop' ? 'stop' : 'play'),
    title,
    run,
    shown,
  );
  button.disabled = busy;
  return button;
}
function taken(app: App, which: Which) {
  const { library, locale, t } = app;
  const keys = library.keys[which];
  if (!keys || !app.taken.includes(which)) return false;
  const word = which === 'stop' ? 'taken' : 'taken.toggle';
  return identify('taken-' + which, el('p', 'told', t(word, { keys: namesOf(locale, keys) })));
}

/** The person presses the new keys. Meanwhile the old ones do nothing. */
export function press(app: App, which: Which) {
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
  const none = round('no-keys', t('keys.none'), picture('trash', 28), () => {
    app.close();
    app.shortcut(which, null);
  });
  app.modal({
    title: nameOfKeys(app, which),
    body: el('div', '', el('div', 'field', input), told),
    more: which === 'toggle' && library.keys.toggle !== null && none,
    submit: () => app.shortcut(which, keys),
    closed: () => app.listen(false),
  });
  app.listen(true);
  app.permit(false);
  input.focus();
}
