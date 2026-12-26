// The first screen: the mouse, the line of the speed, and three round buttons.
import { LIMITS } from '../../../src/core/model';
import type { Limit } from '../../../src/core/model';
import { el, numeric, rounded } from '../../../src/ui/dom';
import type { App } from './app';
import { alive, big, fill, pictures, round, stepper, tell } from './parts';
import type { Dock, Page } from './parts';
import { picture } from './pictures';
import type { Picture } from './pictures';
import { scene } from './scene';
import { press } from './settings';
import { speedLine } from './speed';
import { counter } from './stats';
import { some } from './words';

export function clicks(app: App): Page {
  const { profile: p, busy } = app;
  const below = busy ? counter(app) : p.mode === 'click' && speedLine(app);
  return { body: [scene(app), below], dock: dock(app) };
}

function dock(app: App): Dock {
  const { profile: p, t } = app;
  if (app.ready)
    return [
      beside(app),
      big('primary', t('start'), picture('play', 42), () => app.act('start')),
      limitButton(app),
    ];
  const clicks = p.mode === 'click' || p.sequence.steps.some(({ kind }) => kind === 'click');
  return [
    false,
    clicks
      ? big('pick', t('pick'), picture('aim', 46), () => app.pick())
      : big('add-steps', t('steps.add'), picture('plus', 44), () => app.go('steps')),
  ];
}
/** What goes with the clicks: their steps, their keys, their targets, or one click to see. */
function beside(app: App) {
  const { profile: p, t, single } = app;
  if (p.mode === 'sequence')
    return round('steps', t('steps'), picture('steps', 28), () => app.go('steps'));
  if (p.at === 'pointer')
    return round('shortcut', t('shortcut'), picture('keys', 28), () => press(app, 'toggle'));
  if (!single)
    return round('all-targets', t('targets'), picture('aim', 28), () => app.go('targets'));
  return round('try', t('try'), picture('tap', 28), () => app.attempt(single.id));
}

const MINUTE = 60_000;
type Kind = Limit['kind'] | 'times';
const looks: Record<Kind, Picture> = {
  ...{ infinite: 'infinity', count: 'tally', duration: 'clock', times: 'loop' },
};
/** What ends the run. A sequence counts its rounds. */
function limitOf({ profile: p }: App): { kind: Kind; value: number } {
  const { limit, sequence, mode } = p;
  if (mode === 'sequence')
    return { kind: sequence.loops ? 'times' : 'infinite', value: sequence.loops };
  if (limit.kind === 'infinite') return { kind: limit.kind, value: 0 };
  const value = limit.kind === 'count' ? limit.value : rounded(limit.value / MINUTE);
  return { kind: limit.kind, value };
}
export const limited = (app: App) => limitOf(app).kind !== 'infinite';

function limitButton(app: App) {
  const { t, locale } = app;
  const art = picture(looks[limitOf(app).kind], 28);
  const button = round('limit', '', art, () => limitSheet(app));
  return alive(button, () => {
    const { kind, value } = limitOf(app);
    const text = kind === 'infinite' ? t('limit.infinite') : some(locale, `limit.${kind}`, value);
    tell(button.lastElementChild ?? button, text);
  });
}

/** Ten minutes or a hundred clicks, until the person writes something else. */
const usual = { count: 100, duration: 10, times: 1 };
const ranges = {
  ...{ count: [1, LIMITS.actions], times: [1, LIMITS.repeats] },
  duration: [0.001, LIMITS.duration / MINUTE],
} as const;

function limitSheet(app: App) {
  const { profile: p, t } = app;
  const words = {
    ...{ infinite: t('limit.infinite'), count: t('stat.clicks') },
    ...{ duration: t('minutes'), times: t('stat.loops') },
  };
  const kinds: Kind[] =
    p.mode === 'sequence' ? ['infinite', 'times'] : ['infinite', 'count', 'duration'];
  const set = (kind: Kind, value: number) => {
    if (p.mode === 'sequence') p.sequence.loops = kind === 'infinite' ? 0 : value;
    else if (kind === 'count') p.limit = { kind, value };
    else if (kind === 'duration') p.limit = { kind, value: Math.round(value * MINUTE) };
    else p.limit = { kind: 'infinite' };
  };
  const body = el('div', 'set');
  const show = () => {
    const { kind, value } = limitOf(app);
    const choose = (kind: Kind) => {
      app.edit(() => set(kind, kind === 'infinite' ? 0 : usual[kind]), false);
      show();
    };
    const options = kinds.map((value) => ({
      ...{ value, title: words[value], art: picture(looks[value], 28) },
    }));
    let amount: HTMLElement = el('p', 'forever', t('limit.help'));
    if (kind !== 'infinite') {
      const [low, high] = ranges[kind];
      const whole = kind === 'duration' ? 'any' : '1';
      const field = numeric('limit-value', words[kind], value, low, high, whole);
      app.number(field, (value) => set(kind, value));
      amount = stepper(field, [t('decrease'), t('increase')]);
    }
    fill(body, [pictures('limit', t('limit'), kind, options, choose, true), amount]);
  };
  show();
  app.modal({ title: t('limit'), body, light: true });
  body.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
}
