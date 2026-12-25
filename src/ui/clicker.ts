import { buttons, fixedPoint, LIMITS } from '../core/model';
import type { Target, Unit, Limit } from '../core/model';
import { fromCps, toCps } from '../core/validate';
import {
  btn,
  displayTime,
  el,
  formField,
  grid,
  group,
  hint,
  icon,
  identify,
  label,
  numeric,
  rounded,
  segmented,
  select,
  tool,
} from './dom';
import { pickMenu, targetName } from './tracks';
import type { Popup } from './popup';
import type { Panel } from './panel';
import type { Key } from '../i18n/strings';

// One unit per press. Below 1 CPS a whole unit would fall to the slowest rate,
// one click a day, so move by the leading digit there.
function nudge(value: number, direction: 1 | -1) {
  if (value > 1 || (value === 1 && direction === 1)) return Math.max(1, value + direction);
  const [digits = 1, exponent = 0] = value.toExponential().split('e').map(Number);
  const digit = direction === 1 ? Math.floor(digits) + 1 : Math.ceil(digits) - 1;
  return Number(digit ? digit + 'e' + exponent : '9e' + (exponent - 1));
}

export function speed(app: Panel) {
  const { profile: p, t } = app;
  const cps = p.unit === 'cps';
  const current = cps ? toCps(p.intervalMs) : p.intervalMs;
  const low = cps ? toCps(LIMITS.interval) : 1000 / __FASTEST__;
  const high = cps ? __FASTEST__ : LIMITS.interval;
  const value = numeric(
    'speed',
    t(cps ? 'speed' : 'interval'),
    Math.max(low, Math.min(high, rounded(current))),
    low,
    high,
    'any',
  );
  const other = el('span', 'equivalent');
  const slider = identify('rate-slider', label(el('input'), t('speed') + ' · CPS'));
  slider.type = 'range';
  slider.min = '0';
  slider.max = __FASTEST__ === 1000 ? '300' : '200';
  slider.step = '1';
  const setRate = (v: number) => {
    p.intervalMs = cps ? fromCps(v) : v;
  };
  const refresh = () => {
    const rate = toCps(p.intervalMs);
    const v = cps ? rate : p.intervalMs;
    value.className = v >= 100000 ? 'long' : String(rounded(v)).length > 5 ? 'medium' : '';
    other.textContent = '≈ ' + rounded(cps ? p.intervalMs : rate) + ' ' + (cps ? 'ms' : 'CPS');
    slider.value = String(Math.round(Math.log10(Math.max(1, rate)) * 100));
    slider.style.setProperty(
      '--pos',
      String(Number(slider.value) / (__FASTEST__ === 1000 ? 3 : 2)) + '%',
    );
    slider.setAttribute('aria-valuetext', rounded(rate) + ' CPS');
    minus.disabled = v <= low;
    plus.disabled = v >= high;
  };
  app.number(value, (n) => {
    setRate(n);
    refresh();
  });
  const minus = identify(
    'minus',
    tool(t('decrease'), () => shift(-1), 'minus', 'adjust'),
  );
  const plus = identify(
    'plus',
    tool(t('increase'), () => shift(1), 'plus', 'adjust'),
  );
  function shift(direction: 1 | -1) {
    const from = value.validity.valid ? value.valueAsNumber : current;
    const next = Math.max(low, Math.min(high, rounded(nudge(from, direction))));
    app.edit(() => setRate(next));
  }
  slider.oninput = () => {
    const rate = Number((10 ** (Number(slider.value) / 100)).toPrecision(3));
    app.edit(() => {
      p.intervalMs = fromCps(rate);
    }, false);
    value.value = String(rounded(cps ? rate : p.intervalMs));
    value.setAttribute('aria-invalid', String(!value.validity.valid));
    refresh();
  };
  const units = segmented<Unit>(
    t('speed'),
    p.unit,
    [
      ['cps', 'CPS'],
      ['ms', 'ms'],
    ],
    (unit) =>
      app.edit(() => {
        p.unit = unit;
      }),
  );
  const large = el('div', 'speed-value', value, el('span', 'unit', t(p.unit)));
  refresh();
  return el(
    'section',
    'speed',
    el('div', 'speed-title', icon('speed', 17), el('h2', '', t('speed')), units),
    el('div', 'adjustments', minus, el('div', 'rate', large, other), plus),
    slider,
  );
}

export function clicker(app: Popup) {
  const { profile: p, t } = app;
  const button = select(
    'button',
    t('button'),
    p.button,
    buttons.map((b) => [b, t(b)] as const),
    (v) =>
      app.edit(() => {
        p.button = v;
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
    (v) =>
      app.edit(() => {
        p.limit = v === 'infinite' ? { kind: v } : { kind: v, value: v === 'count' ? 100 : 10000 };
      }),
    'repeat',
  );
  const options = grid(formField(t('button'), button), formField(t('repeat'), limit));
  const extra = el('div', 'limits');
  if (p.limit.kind !== 'infinite') {
    const byCount = p.limit.kind === 'count';
    const title = byCount ? t('count') : t('duration') + ' · ms';
    const input = app.number(
      numeric('limit-value', title, p.limit.value, 1, byCount ? LIMITS.actions : LIMITS.duration),
      (v) => {
        if (p.limit.kind !== 'infinite') p.limit.value = v;
      },
    );
    extra.append(formField(title, input));
  }
  if (p.delayMs > 0)
    extra.append(
      formField(
        t('delay') + ' · ms',
        app.number(numeric('delay-main', t('delay'), p.delayMs, 0, LIMITS.interval), (v) => {
          p.delayMs = v;
        }),
      ),
    );
  const first: Target | undefined = p.targets[0];
  const title = first ? targetName(app, first) : t('emptyTargets');
  const pick = identify(
    'pick',
    btn(t('pick'), () => pickMenu(app, first?.id ?? null), 'outline compact', 'aim'),
  );
  const manage = identify(
    'targets',
    tool(t('targets'), () => app.go('targets'), 'list', 'outline compact'),
  );
  const summary = btn(
    title,
    () => app.go('targets'),
    'summary',
    first?.spec.kind === 'cursor' ? 'cursor' : 'aim',
  );
  summary.title = title;
  const text = summary.lastChild;
  if (text?.nodeType === Node.TEXT_NODE) text.replaceWith(el('span', 'truncate', title));
  if (p.targets.length > 1) summary.append(el('span', 'count', '+' + (p.targets.length - 1)));
  const targetBlock = el(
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
        el('span', 'truncate', p.name === 'Default' ? t('defaultName') : p.name),
      ),
    ),
    group(summary, pick, manage),
  );
  return el('div', 'clicker', speed(app), options, extra, targetBlock);
}

export function controls(app: Popup) {
  const { t, status: s } = app;
  const state = s?.stats.state;
  const running = state === 'RUNNING';
  const toolActive = s && s.tool !== 'none';
  const action = running ? 'pause' : state === 'PAUSED' ? 'resume' : 'start';
  const main = identify(
    'primary',
    btn(t(action), () => app.act({ op: action }), 'primary run', running ? 'pause' : 'play'),
  );
  const shortcut = app.keys.find((k) => k.name === 'toggle')?.shortcut;
  if (shortcut) main.append(el('kbd', '', shortcut));
  main.disabled = !app.canRun || (action === 'start' && !app.hasProgram);
  const stop = identify(
    'stop',
    btn(t('stop'), () => app.act({ op: 'stop' }), 'stop', 'stop'),
  );
  stop.disabled = !app.busy && !s?.issue && !app.waiting;
  const alternate =
    stop.disabled && app.canRun && fixedPoint(app.profile)
      ? identify(
          'background',
          btn(t('background'), () => app.confirmBackground(), 'outline across-tabs', 'tabs'),
        )
      : stop;
  if (alternate !== stop) main.classList.add('paired');
  const actions = toolActive
    ? group(
        ...(s.tool === 'record'
          ? [
              identify(
                'finish-recording',
                btn(t('saveRecording'), () => app.act({ op: 'finish' }), 'primary'),
              ),
            ]
          : []),
        btn(t('cancel'), () => app.act({ op: 'stop' }), 'solid-danger'),
      )
    : group(main, alternate);
  const info = identify('run-info', el('div', 'run-info'));
  const bar = identify('progress', label(el('progress'), t('progress')));
  bar.max = 1;
  const summary = identify(
    'statistics',
    btn(t('stats'), () => app.go('stats'), 'summary-stats'),
  );
  summary.title = t('stats');
  const cell = (key: Key) =>
    el('span', 'metric', el('span', '', t(key)), identify('stat-' + key, el('b')));
  summary.replaceChildren(cell('actions'), cell('effective'), cell('elapsed'), icon('next', 16));
  const footer = el('footer', '', el('div', 'run-progress', info, bar), actions, summary);
  footer.tabIndex = -1;
  return footer;
}

const detailKeys = [
  'status',
  'requested',
  'effective',
  'actions',
  'events',
  'elapsed',
  'mean',
  'peak',
  'current',
  'cycles',
  'runningTotal',
  'progress',
] as const;
export function statPanel(app: Panel) {
  const { t } = app;
  return el(
    'section',
    'scroll stack padded',
    el(
      'div',
      'detail-list',
      ...detailKeys.map((k) => el('div', 'detail', t(k), identify('stat-' + k, el('b')))),
    ),
    btn(t('reset'), () => app.act({ op: 'reset' }), 'outline', 'reset'),
    hint(t('statHelp')),
  );
}
export function patchStats(app: Panel) {
  const { status, t, profile: p } = app;
  const s = status?.stats;
  const byId = (id: string) => document.getElementById(id);
  const number = (n: number) => n.toLocaleString(app.locale, { maximumFractionDigits: 2 });
  const running = s?.state === 'RUNNING' || s?.state === 'PAUSED';
  const progress = s?.progress ?? null;
  const step = s?.actionCount ? s.actionIndex + 1 + ' / ' + s.actionCount : '—';
  const values = {
    actions: number(s?.actions ?? 0),
    effective: number(s?.effectiveCps ?? 0),
    elapsed: displayTime(s?.elapsedMs ?? 0),
    requested: number(s?.requestedCps || toCps(p.intervalMs)),
    mean: number(s?.meanLagMs ?? 0) + ' ms',
    peak: number(s?.maxLagMs ?? 0) + ' ms',
    events: number(s?.events ?? 0),
    current: running ? step : '—',
    cycles: number(s?.loops ?? 0),
    status: t(app.statusKey),
    runningTotal: number(s?.runActions ?? 0),
    progress: progress === null ? '—' : number(100 * progress) + '%',
  };
  for (const key of detailKeys) {
    const node = byId('stat-' + key);
    if (node && node.textContent !== values[key]) node.textContent = values[key];
  }
  const bar = byId('progress');
  if (bar instanceof HTMLProgressElement) {
    bar.hidden = progress === null || !running;
    bar.value = progress ?? 0;
  }
  const finish = byId('finish-recording');
  if (finish instanceof HTMLButtonElement) finish.disabled = !status?.recorded;
  const info = byId('run-info');
  if (info) {
    const message =
      status?.tool === 'record'
        ? t('recording') + ' · ' + status.recorded
        : running && s
          ? s.awaiting
            ? t('needCursor')
            : s.remainingDelayMs > 0
              ? t('starting') + ' ' + Math.ceil(s.remainingDelayMs) + ' ms'
              : s.actionCount > 1
                ? t(s.mode === 'click' ? 'target' : 'step') + ' ' + step
                : progress === null
                  ? ''
                  : values.progress
          : '';
    const text = status?.backgroundId
      ? [t('background'), message].filter(Boolean).join(' · ')
      : message;
    info.hidden = !text;
    if (info.textContent !== text) info.textContent = text;
  }
}
