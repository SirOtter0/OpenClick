import { LIMITS, uid } from '../../../src/core/model';
import { btn, el, identify, textInput } from '../../../src/ui/dom';
import type { App } from './app';
import { copyOf, newProfile } from './model';
import type { Profile } from './model';
import { big, names, pic, tool } from './parts';
import type { Page } from './parts';
import { picture } from './pictures';

/** The first profile has a name in every language until the person gives it another. */
export const nameOfProfile = ({ t }: App, { name }: Profile) =>
  name === 'Default' ? t('defaultName') : name;

/** With more than one profile, the one in use is at the top. */
export function profileChoice(app: App) {
  const { library, profile: p, t } = app;
  if (library.profiles.length < 2) return false;
  const all = library.profiles.map((item) => [item.id, nameOfProfile(app, item)] as const);
  return names('profile', t('profile'), p.id, all, (id) =>
    use(app, () => library.profiles.find((item) => item.id === id) ?? p),
  );
}

export function profiles(app: App): Page {
  const { library, profile: p, t, busy } = app;
  const full = library.profiles.length >= LIMITS.profiles;
  const rows = library.profiles.map((item) => {
    const active = item === p;
    const choose = btn(
      '',
      () => {
        if (!active) use(app, () => item);
      },
      'profile',
    );
    const name = nameOfProfile(app, item);
    choose.append(pic(picture(active ? 'check' : 'mark')), el('span', 'long', name));
    choose.title = name;
    choose.setAttribute('aria-pressed', String(active));
    return el('div', 'item entry', choose, active && !busy && actions(app, full));
  });
  const add = big('new-profile', t('create'), picture('plus', 44), () => editName(app, 'create'));
  add.disabled = full;
  return { body: rows, dock: [false, add] };
}

/** What can be done with the profile that is in use. */
function actions(app: App, full: boolean) {
  const { library, profile: p, t } = app;
  const copy = tool('duplicate', t('duplicate'), picture('copy', 22), () =>
    editName(app, 'duplicate'),
  );
  copy.disabled = full;
  const remove = () =>
    app.confirm(t('removeProfile'), () =>
      use(app, () => {
        library.profiles = library.profiles.filter((item) => item !== p);
        return library.profiles[0] ?? p;
      }),
    );
  return el(
    'span',
    'tools',
    tool('rename', t('rename'), picture('pen', 22), () => editName(app, 'rename')),
    copy,
    library.profiles.length > 1 && tool('remove', t('remove'), picture('trash', 22), remove),
  );
}

/** The counter belongs to the profile that was in use. */
export function use(app: App, change: () => Profile) {
  app.edit(() => {
    app.library.active = change().id;
  });
  if (app.report) app.act('reset');
}

function editName(app: App, kind: 'create' | 'rename' | 'duplicate') {
  const { profile: p, t } = app;
  const shown = nameOfProfile(app, p);
  // Leave room for the suffix, without half of a character at the cut.
  const copied = () => shown.slice(0, 49).replace(/\p{Cs}$/u, '') + ' · ' + t('copy');
  const first = { create: () => '', rename: () => shown, duplicate: copied }[kind]();
  const input = identify('new-name', textInput(t('name'), first));
  input.addEventListener('input', () => {
    // Spaces alone are no name, and then the browser asks for one.
    if (!input.value.trim()) input.value = '';
  });
  app.modal({
    title: t(kind),
    body: el('label', 'field', t('name'), input),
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
