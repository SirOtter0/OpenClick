import { buttons, LIMITS } from '../../../src/core/model';
import type { Limit } from '../../../src/core/model';
import { speed } from '../../../src/ui/clicker';
import {
  btn,
  el,
  formField,
  grid,
  group,
  icon,
  identify,
  label,
  numeric,
  select,
  tool,
} from '../../../src/ui/dom';
import type { App } from './app';
import { nameOf, paced } from './model';
import { nameOfProfile } from './profiles';

/** The screen of the clicker. */
export function clicks(app: App) {
  const { profile: p, t } = app;
  const button = select(
    'button',
    t('button'),
    p.button,
    buttons.map((name) => [name, t(name)] as const),
    (name) =>
      app.edit(() => {
        p.button = name;
        p.intervalMs = paced(name, p.intervalMs);
      }),
    'mouse',
  );
  const limit = select<Limit['kind']>(
    'limit',
    t('repeat'),
    p.limit.kind,
    [
      ['infinite', t('infinite')],
      ['count', t('count')],
      ['duration', t('duration')],
    ],
    (kind) =>
      app.edit(() => {
        p.limit = kind === 'infinite' ? { kind } : { kind, value: kind === 'count' ? 100 : 10000 };
      }),
    'repeat',
  );
  return el(
    'div',
    'clicker',
    speed(app),
    grid(formField(t('button'), button), formField(t('repeat'), limit)),
    limits(app),
    target(app),
  );
}

function limits(app: App) {
  const { profile: p, t } = app;
  const extra = el('div', 'limits');
  const { limit } = p;
  if (limit.kind !== 'infinite') {
    const byCount = limit.kind === 'count';
    const title = byCount ? t('count') : t('duration') + ' · ms';
    const most = byCount ? LIMITS.actions : LIMITS.duration;
    const input = app.number(numeric('limit-value', title, limit.value, 1, most), (value) => {
      limit.value = value;
    });
    extra.append(formField(title, input));
  }
  if (p.delayMs > 0) {
    const input = numeric('delay-main', t('delay'), p.delayMs, 0, LIMITS.interval);
    const delay = app.number(input, (value) => {
      p.delayMs = value;
    });
    extra.append(formField(t('delay') + ' · ms', delay));
  }
  return extra;
}

function target(app: App) {
  const { profile: p, t } = app;
  const [first] = p.targets;
  const name = first ? nameOf(app.locale, first, app.methodOf(first)) : t('emptyTargets');
  const summary = identify(
    'target',
    btn('', () => app.go('targets'), 'summary', 'aim'),
  );
  summary.append(el('span', 'truncate', name));
  summary.title = name;
  if (p.targets.length > 1) summary.append(el('span', 'count', '+' + (p.targets.length - 1)));
  return el(
    'div',
    'target-block',
    el(
      'div',
      'target-label',
      el('span', 'caption', t('target')),
      el(
        'span',
        'profile-name',
        icon('profiles', 14),
        el('span', 'truncate', nameOfProfile(app, p)),
      ),
    ),
    group(
      summary,
      identify(
        'pick',
        btn(t('pick'), () => app.pick(first), 'outline compact', 'aim'),
      ),
      identify(
        'targets',
        tool(t('targets'), () => app.go('targets'), 'list', 'outline compact'),
      ),
    ),
  );
}

/** What is always in view: how it goes, Start and Stop, and the counter. */
export function controls(app: App, lines: HTMLElement) {
  const { t, busy, single } = app;
  const action = !busy ? 'start' : app.paused ? 'resume' : 'pause';
  const main = btn(
    t(action),
    () => app.act({ op: action }),
    'primary run',
    action === 'pause' ? 'pause' : 'play',
  );
  main.disabled = !busy && !app.ready;
  const stop = btn(t('stop'), () => app.act({ op: 'stop' }), 'stop', 'stop');
  stop.disabled = !busy;
  const other =
    single && !busy
      ? identify(
          'try',
          btn(t('try'), () => app.attempt(single.id), 'outline try', 'click'),
        )
      : identify('stop', stop);
  const bar = identify('progress', label(el('progress'), t('progress')));
  bar.max = 1;
  const cell = (key: 'actions' | 'effective' | 'elapsed') =>
    el('span', 'metric', el('span', '', t(key)), identify('stat-' + key, el('b')));
  const statistics = btn('', () => app.go('stats'), 'summary-stats');
  statistics.title = t('stats');
  statistics.append(cell('actions'), cell('effective'), cell('elapsed'), icon('next', 16));
  const footer = el(
    'footer',
    '',
    lines,
    el('div', 'run-progress', identify('run-info', el('div', 'run-info')), bar),
    group(identify('primary', main), other),
    identify('statistics', statistics),
  );
  footer.tabIndex = -1;
  return footer;
}
