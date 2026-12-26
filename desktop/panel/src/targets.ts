import { LIMITS, requireThat } from '../../../src/core/model';
import { btn, el, formField, hint, icon, identify, rounded, select } from '../../../src/ui/dom';
import { paged, rateFields, row } from '../../../src/ui/tracks';
import type { App } from './app';
import { nameOf, paced } from './model';
import type { Target, Way } from './model';

/** The targets of the profile, in the order of the clicks. */
export function targetList(app: App) {
  const { t, profile: p } = app;
  const { targets } = p;
  const list = paged(app, targets, (i) => {
    const target = targets[i];
    requireThat(target);
    const { button, intervalMs } = target;
    const remove = () =>
      app.confirm(t('deleteTarget'), () =>
        app.edit(() => {
          targets.splice(i, 1);
          p.sequence.steps = p.sequence.steps.filter(
            (step) => step.kind !== 'click' || step.targetId !== target.id,
          );
        }),
      );
    return row(
      app,
      targets,
      i,
      nameOf(app.locale, target, app.methodOf(target)),
      t(button ?? p.button) + ' · ' + rounded(intervalMs ?? p.intervalMs) + ' ms',
      'aim',
      () => app.open(target),
      remove,
    );
  });
  const add = identify(
    'add-target',
    btn(t('addTarget'), () => app.pick(), 'primary', 'plus'),
  );
  add.disabled = targets.length >= LIMITS.targets;
  const all = targets.length ? list : el('p', 'empty', t('emptyTargets'));
  return el('section', 'scroll padded', app.fields('stack', add, hint(t('targetHelp')), all));
}

/** What one target does. Each change counts at once, so that Try shows it. */
export function targetEditor(app: App, target: Target, lines: HTMLElement) {
  const { t, profile: p } = app;
  const name = nameOf(app.locale, target, app.methodOf(target));
  const place = identify('place', el('div', 'summary', icon('aim'), el('span', 'truncate', name)));
  place.title = name;
  const repick = btn(t('repick'), () => app.pick(target, target.way), 'outline compact', 'aim');
  const attempt = btn(t('try'), () => app.attempt(target.id), 'outline try', 'click');
  // Only the left button can press a control.
  const other = target.place.control && (target.button ?? p.button) === 'left';
  const content = app.fields(
    'stack',
    el('div', 'place', place, identify('repick', repick)),
    other && wayField(app, target),
    rate(app, target),
    lines,
    identify('try', attempt),
  );
  return el('section', 'scroll padded', content);
}

function wayField(app: App, target: Target) {
  const { t } = app;
  const ways = ['auto', 'press', 'point'] as const;
  const way = select<Way>(
    'way',
    t('way'),
    target.way,
    ways.map((way) => [way, t(`way.${way}`)]),
    (way) =>
      app.edit(() => {
        target.way = way;
      }),
  );
  return formField(t('way'), way);
}

function rate(app: App, target: Target) {
  const { button, intervalMs } = target;
  const item = { button, intervalMs };
  const { body, save } = rateFields(app, item);
  const ms = body.querySelector<HTMLInputElement>('#edit-ms');
  requireThat(ms);
  app.number(ms, (value) => {
    target.intervalMs = value;
  });
  body.addEventListener('change', (event) => {
    // The number has its own way to be saved, without a redraw.
    if (event.target === ms) return;
    save();
    if (!ms.disabled && !ms.validity.valid) item.intervalMs = target.intervalMs;
    if (item.button !== button) item.intervalMs = slowed(item, app.profile.intervalMs);
    app.edit(() => Object.assign(target, item));
  });
  return body;
}

/** A double click needs more time than a click, so it may need a speed of its own. */
export function slowed(
  { button, intervalMs }: Pick<Target, 'button' | 'intervalMs'>,
  inherited: number,
): number | null {
  const now = intervalMs ?? inherited;
  const least = paced(button ?? 'left', now);
  return least === now ? intervalMs : least;
}
