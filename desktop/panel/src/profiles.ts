import { LIMITS, uid } from '../../../src/core/model';
import { btn, el, formField, grid, icon, identify, textInput } from '../../../src/ui/dom';
import type { App } from './app';
import { copyOf, newProfile } from './model';
import type { Profile } from './model';

/** The first profile has a name in every language until the person gives it another. */
export const nameOfProfile = ({ t }: App, { name }: Profile) =>
  name === 'Default' ? t('defaultName') : name;

export function profiles(app: App) {
  const { library, profile: p, t } = app;
  const list = el('div', 'profile-list');
  for (const item of library.profiles) {
    const active = item === p;
    const name = nameOfProfile(app, item);
    const choose = btn(
      '',
      () => {
        if (!active) use(app, () => item);
      },
      'profile' + (active ? ' selected' : ''),
      'profiles',
    );
    choose.append(el('span', 'truncate', name), active ? icon('check') : el('span', 'spacer'));
    choose.setAttribute('aria-pressed', String(active));
    choose.title = t('activate') + ' · ' + name;
    list.append(choose);
  }
  const remove = () =>
    app.confirm(t('removeProfile'), () =>
      use(app, () => {
        library.profiles = library.profiles.filter((item) => item !== p);
        return library.profiles[0] ?? p;
      }),
    );
  const tool = (id: string, name: 'rename' | 'duplicate', symbol: 'edit' | 'copy') =>
    identify(
      id,
      btn(t(name), () => editName(app, name), 'outline compact', symbol),
    );
  const add = identify(
    'new-profile',
    btn(t('create'), () => editName(app, 'create'), 'primary', 'plus'),
  );
  const copy = tool('duplicate', 'duplicate', 'copy');
  add.disabled = copy.disabled = library.profiles.length >= LIMITS.profiles;
  const trash = identify('remove', btn(t('remove'), remove, 'outline danger compact', 'trash'));
  trash.disabled = library.profiles.length <= 1;
  return el(
    'section',
    'scroll padded',
    app.fields('stack tight', add, list, grid(tool('rename', 'rename', 'edit'), copy), grid(trash)),
  );
}

/** The counter belongs to the profile that was in use. */
function use(app: App, change: () => Profile) {
  app.edit(() => {
    app.library.active = change().id;
  });
  if (app.status) app.act({ op: 'reset' });
}

function editName(app: App, kind: 'create' | 'rename' | 'duplicate') {
  const { profile: p, t } = app;
  const shown = nameOfProfile(app, p);
  // Leave room for the suffix, without half of a character at the cut.
  const copied = () => shown.slice(0, 49).replace(/\p{Cs}$/u, '') + ' · ' + t('copy');
  const first = { create: () => '', rename: () => shown, duplicate: copied }[kind]();
  const input = textInput(t('name'), first);
  input.addEventListener('input', () => {
    // Spaces alone are no name, and then the browser asks for one.
    if (!input.value.trim()) input.value = '';
  });
  app.modal({
    title: t(kind),
    body: formField(t('name'), input),
    submit() {
      const name = input.value.trim();
      if (kind === 'rename') {
        if (name !== shown)
          app.edit(() => {
            p.name = name;
          });
        return;
      }
      const made = kind === 'create' ? newProfile(name) : copyOf(p, uid(), name);
      use(app, () => {
        app.library.profiles.push(made);
        return made;
      });
    },
  });
  input.select();
}
