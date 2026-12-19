import type { Popup } from './popup';
import {
  btn,
  el,
  formField,
  grid,
  hint,
  icon,
  identify,
  nav,
  numeric,
  select,
  textInput,
} from './dom';
import { checkName } from '../core/validate';
import { LIMITS, newProfile, problem, requireThat, uid } from '../core/model';
import type { Library, Profile, Theme } from '../core/model';
import { decodeProfile, encodeProfile } from '../core/library';
import { openShortcuts } from '../platform/browser';
import type { Key } from '../i18n/strings';

export function preferences(app: Popup) {
  const { data, profile, t } = app;
  const locale = select<Library['language']>(
    'language',
    t('language'),
    data.language,
    [
      ['auto', t('auto')],
      ['en', 'English'],
      ['es', 'Español'],
      ['ca', 'Català'],
    ],
    (v) =>
      app.edit(() => {
        data.language = v;
      }),
  );
  const theme = select<Theme>(
    'theme',
    t('theme'),
    data.theme,
    [
      ['auto', t('auto')],
      ['light', t('light')],
      ['dark', t('dark')],
    ],
    (v) =>
      app.edit(() => {
        data.theme = v;
      }),
  );
  // Preference writes also change the library revision used by captures.
  for (const wrapper of [locale, theme]) {
    const input = wrapper.querySelector('select');
    if (input) input.disabled = Boolean(app.status && app.status.tool !== 'none');
  }
  const delay = app.number(
    numeric('delay', t('delay'), profile.delayMs, 0, LIMITS.interval),
    (v) => {
      profile.delayMs = v;
    },
  );
  const markers = identify('markers', el('input'));
  markers.type = 'checkbox';
  markers.checked = profile.markers;
  markers.onchange = () => {
    app.edit(() => {
      profile.markers = markers.checked;
    });
    if (!markers.checked && app.status && !app.busy) app.act({ op: 'clear' });
  };
  const pick = select<'point' | 'element'>(
    'default-pick',
    t('pickTitle'),
    profile.pick,
    [
      ['point', t('point')],
      ['element', t('element')],
    ],
    (v) =>
      app.edit(() => {
        profile.pick = v;
      }),
  );
  const advanced = el(
    'fieldset',
    'stack tight',
    grid(formField(t('delay') + ' · ms', delay), formField(t('pickTitle'), pick)),
    el('label', 'switch', t('markers'), markers),
  );
  advanced.disabled = app.busy;
  return el(
    'section',
    'scroll stack padded',
    grid(formField(t('language'), locale), formField(t('theme'), theme)),
    el('h2', '', t('advanced')),
    advanced,
    el(
      'div',
      'links',
      nav(t('profiles'), () => app.go('profiles'), 'profiles', String(data.profiles.length)),
      nav(t('shortcuts'), () => app.go('shortcuts'), 'keys'),
      nav(t('help'), () => app.go('help'), 'help'),
    ),
    el('p', 'version', 'OpenClick v' + __OPENCLICK_VERSION__ + ' · MIT'),
  );
}

export function help(app: Popup) {
  const { t } = app;
  const notes: [Key, Key][] = [
    ['speed', 'helpSpeed'],
    ['targets', 'helpTargets'],
    ['sequence', 'helpSteps'],
    ['stop', 'helpStop'],
    ['limits', 'helpLimit'],
    ['privacy', 'helpPrivacy'],
  ];
  return el(
    'section',
    'scroll stack padded',
    el(
      'div',
      'about',
      el('b', '', 'OpenClick v' + __OPENCLICK_VERSION__),
      el('p', '', 'Fast. Free. Open Source.'),
    ),
    ...notes.map(([title, text]) =>
      el('div', 'stack tight', el('h2', '', t(title)), hint(t(text))),
    ),
    nav(t('shortcuts'), () => app.go('shortcuts'), 'keys'),
  );
}

export function keySettings(app: Popup) {
  const { t } = app;
  const key = (name: string) => app.keys.find((k) => k.name === name)?.shortcut || t('unassigned');
  const commands = [
    ['toggle', 'toggle'],
    ['stop', 'stop'],
    ['pick', 'pickTitle'],
    ['_execute_action', 'open'],
  ] as const;
  return el(
    'section',
    'scroll stack padded',
    el(
      'div',
      'detail-list',
      ...commands.map(([id, text]) => el('div', 'detail', t(text), el('kbd', '', key(id)))),
      el('div', 'detail', t('pageStop'), el('kbd', '', 'Esc')),
    ),
    hint(t('keyHelp')),
    btn(
      t('configure'),
      () => {
        void openShortcuts().catch(() => app.showError('failed'));
      },
      'primary',
      'keys',
    ),
  );
}

function addProfile(app: Popup, p: Profile) {
  requireThat(app.data.profiles.length < LIMITS.profiles, 'capacity');
  const changed = app.edit(() => {
    app.data.profiles.push(p);
    app.data.active = p.id;
  });
  if (changed && app.status) app.act({ op: 'clear' });
}

function nameEditor(app: Popup, kind: 'create' | 'rename' | 'duplicate') {
  const { profile: p, t } = app;
  const input = textInput(
    t('name'),
    kind === 'create' ? '' : kind === 'rename' ? p.name : p.name.slice(0, 49) + ' · ' + t('copy'),
  );
  app.modal({
    title: t(kind),
    body: formField(t('name'), input),
    submit: () => {
      const name = input.value.trim();
      checkName(name);
      if (kind === 'rename')
        app.edit(() => {
          p.name = name;
        });
      else if (kind === 'duplicate') addProfile(app, { ...structuredClone(p), name, id: uid() });
      else addProfile(app, newProfile(name));
    },
  });
  input.select();
}

function download(app: Popup) {
  try {
    const json = encodeProfile(app.profile);
    const link = el('a');
    link.download = 'OpenClick-' + app.profile.id.slice(0, 8) + '.json';
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    link.href = url;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } catch (e) {
    app.showError(problem(e));
  }
}

export function profiles(app: Popup) {
  const { profile: p, data, t } = app;
  const list = el('div', 'profile-list');
  for (const item of data.profiles) {
    const active = item === p;
    const name = item.name === 'Default' ? t('defaultName') : item.name;
    const choose = btn(
      name,
      () => {
        if (active) return;
        app.edit(() => {
          data.active = item.id;
        });
        if (app.status) app.act({ op: 'clear' });
      },
      'profile' + (active ? ' selected' : ''),
      'profiles',
    );
    choose.setAttribute('aria-pressed', String(active));
    choose.title = t('activate') + ' · ' + name;
    choose.append(active ? icon('check') : el('span', 'spacer'));
    list.append(choose);
  }
  const remove = btn(
    t('remove'),
    () =>
      app.confirm(t('removeProfile'), () => {
        app.edit(() => {
          data.profiles = data.profiles.filter((item) => item !== p);
          const next = data.profiles[0];
          requireThat(next);
          data.active = next.id;
        });
        if (app.status) app.act({ op: 'clear' });
      }),
    'outline danger compact',
    'trash',
  );
  remove.disabled = data.profiles.length <= 1;
  const reset = btn(
    t('resetProfile'),
    () =>
      app.confirm(
        t('resetConfirm'),
        () => {
          app.edit(() => Object.assign(p, newProfile(p.name), { id: p.id }));
          if (app.status) app.act({ op: 'clear' });
        },
        t('resetProfile'),
      ),
    'outline compact',
    'reset',
  );
  const input = identify('file', el('input'));
  input.type = 'file';
  input.accept = '.json,application/json';
  input.hidden = true;
  input.onchange = async () => {
    try {
      const file = input.files?.[0];
      if (!file) return;
      requireThat(file.size <= LIMITS.fileBytes, 'oversize');
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      addProfile(app, decodeProfile(text));
    } catch (e) {
      app.showError(e instanceof TypeError ? 'invalid' : problem(e));
    } finally {
      input.value = '';
    }
  };
  const add = identify(
    'new-profile',
    btn(t('create'), () => nameEditor(app, 'create'), 'primary', 'plus'),
  );
  const duplicate = btn(
    t('duplicate'),
    () => nameEditor(app, 'duplicate'),
    'outline compact',
    'copy',
  );
  const upload = identify(
    'import',
    btn(t('import'), () => input.click(), 'outline compact', 'import'),
  );
  add.disabled = duplicate.disabled = upload.disabled = data.profiles.length >= LIMITS.profiles;
  const content = el(
    'fieldset',
    'stack tight',
    add,
    list,
    grid(
      btn(t('rename'), () => nameEditor(app, 'rename'), 'outline compact', 'edit'),
      duplicate,
    ),
    grid(
      upload,
      identify(
        'export',
        btn(t('export'), () => download(app), 'outline compact', 'export'),
      ),
    ),
    input,
    grid(reset, remove),
    hint(t('helpPrivacy')),
  );
  content.disabled = app.busy;
  return el('section', 'scroll padded', content);
}
