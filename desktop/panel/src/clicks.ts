// The first screen: one sentence that says what a run does. What is underlined can be changed.
import { buttons, LIMITS } from '../../../src/core/model';
import type { Button, Limit, Unit } from '../../../src/core/model';
import { toCps } from '../../../src/core/validate';
import { el, identify, label, numeric, rounded } from '../../../src/ui/dom';
import type { App } from './app';
import { done, intervalOf, markOf, marks, paced, rateOf } from './model';
import { alive, big, choice, hole, line, link, lock, phrase, quiet, tell } from './parts';
import type { Page, Wire } from './parts';
import { nameOfProfile, use } from './profiles';
import { meter } from './stats';
import { some } from './words';

export function clicks(app: App): Page {
  const { profile: p, t, busy, single } = app;
  const sequence = p.mode === 'sequence';
  const empty = !(sequence ? p.sequence.steps : p.targets).length;
  const rest = sequence ? [loops(app)] : [speed(app), limit(app)];
  // They come into play once there is something to click.
  if (empty) for (const node of rest) lock(node).classList.add('later');
  const say = el(
    'div',
    'say',
    line(verb(app)),
    line(...(sequence ? steps(app, empty) : place(app))),
    ...rest,
  );
  const body = [lock(say, busy), meter(app)];
  if (!app.ready)
    return {
      body,
      buttons: [
        sequence
          ? big('add-steps', t('steps.add'), () => app.go('steps'))
          : big('pick', t('pick'), () => app.pick()),
      ],
    };
  return {
    body,
    buttons: [
      big('primary', t('start'), () => app.act('start')),
      single !== undefined && quiet('try', t('try'), () => app.attempt(single.id)),
    ],
  };
}

/** With more than one profile, the one in use is at the top. */
export function profileChoice(app: App) {
  const { library, profile: p, t } = app;
  if (library.profiles.length < 2) return false;
  return choice({
    id: 'profile',
    title: t('profile'),
    value: p.id,
    options: library.profiles.map(({ id }) => id),
    say: (id) => nameOfProfile(app, library.profiles.find((item) => item.id === id) ?? p),
    run: (id) => use(app, () => library.profiles.find((item) => item.id === id) ?? p),
  });
}

function verb(app: App) {
  const { profile: p, t, single } = app;
  return choice<Button | 'sequence'>({
    id: 'button',
    title: t('button'),
    value: p.mode === 'sequence' ? 'sequence' : done(p).button,
    options: [...buttons, 'sequence'],
    say: (name) => t(`verb.${name}`),
    run: (name) =>
      app.edit(() => {
        p.mode = name === 'sequence' ? name : 'click';
        if (name === 'sequence') return;
        p.button = name;
        if (single) single.button = null;
        const now = done(p).intervalMs;
        if (paced(name, now) !== now) pace(app, paced(name, now));
      }),
  });
}

function place(app: App) {
  const { profile: p, t } = app;
  const [first, second] = p.targets;
  if (!first) return phrase(t('at'), { target: hole(() => app.pick()) });
  if (!second) return [link('target', t('at'), app.nameOf(first), () => app.pick(first))];
  const several = t('target.several', { count: String(p.targets.length) });
  return [link('target', t('at'), several, () => app.go('targets'))];
}

/** The number, the way to say it, and a line that changes it with one movement. */
function speed(app: App) {
  const { profile: p, t } = app;
  const now = () => done(p).intervalMs;
  const field = rateField(app, 'speed', p.unit, now(), (ms) => pace(app, ms), app.number);
  const unit = choice<Unit>({
    id: 'unit',
    title: t('rate.unit'),
    value: p.unit,
    options: ['cps', 'ms'],
    say: (unit) => app.rate(now(), unit),
    run: (unit) =>
      app.edit(() => {
        p.unit = unit;
      }),
    field,
  });
  if (p.unit === 'ms') return line(unit);
  const slider = identify('rate-slider', label(el('input'), t('speed')));
  slider.type = 'range';
  slider.max = String(marks.length - 1);
  slider.oninput = () => {
    const cps = marks[slider.valueAsNumber] ?? 1;
    field.value = String(cps);
    app.edit(() => pace(app, 1000 / cps), false);
  };
  alive(slider, () => {
    slider.value = String(markOf(toCps(now())));
    slider.style.setProperty('--at', String(slider.valueAsNumber / (marks.length - 1)));
    slider.setAttribute('aria-valuetext', app.rate(now()).full);
  });
  const node = line(unit, slider);
  node.classList.add('rate');
  return node;
}

/** The only target may have had a speed of its own. */
function pace({ profile: p, single }: App, intervalMs: number) {
  p.intervalMs = intervalMs;
  if (single) single.intervalMs = null;
}

/** Clicks a second, or seconds between them. */
export function rateField(
  { t }: App,
  id: string,
  unit: Unit,
  intervalMs: number,
  accept: (intervalMs: number) => void,
  wire: Wire,
) {
  const [low, high] =
    unit === 'cps'
      ? [toCps(LIMITS.interval), __FASTEST__]
      : [1 / __FASTEST__, LIMITS.interval / 1000];
  const least = rounded(low);
  const value = Math.max(least, Math.min(high, rateOf(unit, intervalMs)));
  return wire(numeric(id, t('speed'), value, least, high, 'any'), (rate) =>
    accept(intervalOf(unit, rate)),
  );
}

const MINUTE = 60_000;
/** Ten minutes or a hundred clicks, until the person writes something else. */
const usual = { count: 100, duration: 10 * MINUTE };

function limit(app: App) {
  const { profile: p, t, locale } = app;
  const { limit } = p;
  const now = (kind: 'count' | 'duration') => {
    const value = limit.kind === kind ? limit.value : usual[kind];
    return kind === 'count' ? value : rounded(value / MINUTE);
  };
  let field: HTMLInputElement | undefined;
  if (limit.kind !== 'infinite') {
    const count = limit.kind === 'count';
    const [low, high] = count ? [1, LIMITS.actions] : [0.001, LIMITS.duration / MINUTE];
    const title = t(count ? 'count' : 'duration');
    field = numeric('limit-value', title, now(limit.kind), low, high, count ? '1' : 'any');
    app.number(field, (value) => {
      limit.value = count ? value : Math.round(value * MINUTE);
    });
  }
  const node = line(
    choice<Limit['kind']>({
      id: 'limit',
      title: t('repeat'),
      value: limit.kind,
      options: ['infinite', 'count', 'duration'],
      say: (kind) =>
        kind === 'infinite' ? t('limit.infinite') : some(locale, `limit.${kind}`, now(kind)),
      run: (kind) =>
        app.edit(() => {
          p.limit = kind === 'infinite' ? { kind } : { kind, value: usual[kind] };
        }),
      field,
    }),
    app.busy && limit.kind !== 'infinite' && progress(app),
  );
  return node;
}

/** The steps have a screen of their own. During a run it says which one it is at. */
function steps(app: App, empty: boolean) {
  const { profile: p, t, locale, busy } = app;
  const { length } = p.sequence.steps;
  const open = () => app.go('steps');
  if (empty) return [t('steps.of').split('{n}')[0], hole(open)];
  const text = () => {
    const stats = app.report?.stats;
    if (!busy || !stats) return some(locale, 'steps.of', length).full;
    return t('steps.at', { at: String(stats.actionIndex + 1), of: String(stats.actionCount) });
  };
  const button = link('steps', '{target}', '', open);
  for (const inner of button.children) alive(button, () => tell(inner, text()));
  return [button];
}

function loops(app: App) {
  const { profile: p, t, locale } = app;
  const { sequence } = p;
  const field =
    sequence.loops > 0
      ? app.number(
          numeric('loop-count', t('times'), sequence.loops, 1, LIMITS.repeats, '1'),
          (value) => {
            sequence.loops = value;
          },
        )
      : undefined;
  return line(
    choice({
      id: 'loops',
      title: t('repeat'),
      value: field ? 'times' : 'infinite',
      options: ['times', 'infinite'],
      say: (kind) =>
        kind === 'infinite'
          ? t('loops.infinite')
          : some(locale, 'loops.times', sequence.loops || 1),
      run: (kind) =>
        app.edit(() => {
          sequence.loops = kind === 'infinite' ? 0 : 1;
        }),
      field,
    }),
    app.busy && field !== undefined && progress(app),
  );
}

function progress(app: App) {
  const bar = identify('progress', label(el('progress'), app.t('progress')));
  bar.max = 1;
  return alive(bar, () => {
    bar.value = app.report?.stats.progress ?? 0;
  });
}
