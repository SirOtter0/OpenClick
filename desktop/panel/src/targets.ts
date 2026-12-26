// The places that are clicked one after another, and the screen of one of them.
import { buttons, LIMITS } from '../../../src/core/model';
import type { Button } from '../../../src/core/model';
import { el } from '../../../src/ui/dom';
import type { App } from './app';
import { rateField } from './clicks';
import { paced } from './model';
import type { Target, Way } from './model';
import { big, choice, line, link, quiet, row } from './parts';
import type { Page, Wire } from './parts';
import { sentence } from './words';

/** The targets of the profile, in the order of the clicks. */
export function targetList(app: App): Page {
  const { t, profile: p } = app;
  const { targets } = p;
  const tools = { up: t('up'), down: t('down'), remove: t('remove') };
  const names = targets.map((target) => app.nameOf(target));
  const rows = targets.map((target, i) => {
    const { button, intervalMs, place } = target;
    const name = names[i] ?? '';
    const x = String(Math.round(place.point.x));
    const y = String(Math.round(place.point.y));
    // Only what is different from the profile, or from another one with the same name.
    const detail = [
      button && button !== p.button && t(`verb.${button}`),
      intervalMs !== null && app.rate(intervalMs).full,
      names.indexOf(name) !== names.lastIndexOf(name) && t('target.spot', { x, y }),
    ];
    return row(
      i,
      targets.length,
      sentence(name),
      detail.filter(Boolean).join(', '),
      tools,
      () => app.open(target),
      (to) => app.move(targets, i, to),
      () => app.confirm(t('deleteTarget'), () => app.edit(() => remove(app, target))),
    );
  });
  const add = big('add-target', t('targets.add'), () => app.pick());
  add.disabled = targets.length >= LIMITS.targets;
  return { body: rows, buttons: [add] };
}

/** Its steps have nothing to click any more. */
function remove({ profile: p }: App, target: Target) {
  const { id } = target;
  p.targets = p.targets.filter((item) => item.id !== id);
  const { steps } = p.sequence;
  p.sequence.steps = steps.filter((step) => step.kind !== 'click' || step.targetId !== id);
}

/** What one target does. Each change counts at once, so that Try shows it. */
export function targetPage(app: App, target: Target): Page {
  const { t, profile: p } = app;
  // Only the left button can press a control.
  const other = target.place.control && (target.button ?? p.button) === 'left';
  const again = () => app.pick(target, target.way);
  const change = (values: Partial<Own>) => app.edit(() => Object.assign(target, values));
  const lines = [
    line(verbOf(app, target, p.button, p.intervalMs, change)),
    line(link('repick', t('at'), app.nameOf(target), again)),
    line(timing(app, target, p.intervalMs, change, app.number)),
    other && line(way(app, target)),
  ];
  return {
    body: [el('div', 'say', ...lines)],
    buttons: [
      big('try', t('try'), () => app.attempt(target.id)),
      quiet('remove', t('remove'), () =>
        app.confirm(t('deleteTarget'), () => app.edit(() => remove(app, target))),
      ),
    ],
  };
}

function way(app: App, target: Target) {
  const { t } = app;
  return choice<Way>({
    id: 'way',
    title: t('way'),
    value: target.way,
    options: ['auto', 'press', 'point'],
    say: (way) => t(`way.${way}`),
    run: (way) =>
      app.edit(() => {
        target.way = way;
      }),
  });
}

/** What a target or a step has of its own. Without it, it does what the others do. */
export interface Own {
  button: Button | null;
  intervalMs: number | null;
}

export function verbOf(
  { t }: App,
  { button, intervalMs }: Own,
  usual: Button,
  usualMs: number,
  change: (values: Own) => void,
) {
  return choice<Button>({
    id: 'edit-button',
    title: t('button'),
    value: button ?? usual,
    options: buttons,
    say: (name) => t(`verb.${name}`),
    run: (name) => {
      // A double click needs more time than a click, so it may need a speed of its own.
      const now = intervalMs ?? usualMs;
      const least = paced(name, now);
      const own = least === now ? intervalMs : least;
      change({ button: name === usual ? null : name, intervalMs: own });
    },
  });
}

export function timing(
  app: App,
  item: Own,
  usualMs: number,
  change: (values: Pick<Own, 'intervalMs'>) => void,
  wire: Wire,
) {
  const { t, profile: p } = app;
  const { intervalMs } = item;
  const accept = (ms: number) => {
    item.intervalMs = ms;
  };
  return choice({
    id: 'timing',
    title: t('speed'),
    value: intervalMs === null ? 'standard' : 'custom',
    options: ['standard', 'custom'],
    say: (kind) => (kind === 'custom' ? app.rate(item.intervalMs ?? usualMs) : t('rate.profile')),
    run: (kind) => change({ intervalMs: kind === 'custom' ? usualMs : null }),
    field:
      intervalMs === null
        ? undefined
        : rateField(app, 'edit-speed', p.unit, intervalMs, accept, wire),
  });
}
