// The places that are clicked one after another, and the screen of one of them.
import { buttons, LIMITS } from '../../../src/core/model';
import type { Button } from '../../../src/core/model';
import { el } from '../../../src/ui/dom';
import type { App } from './app';
import { paced } from './model';
import type { Target, Way } from './model';
import { big, door, item, lock, names, pictures, round, row, stepper, toggle } from './parts';
import type { Page, Wire } from './parts';
import { hare, mouse, picture } from './pictures';
import { rateField } from './speed';
import { sentence } from './words';

/** The targets of the profile, in the order of the clicks. */
export function targetList(app: App): Page {
  const { t, profile: p } = app;
  const { targets } = p;
  const tools = { up: t('up'), down: t('down'), remove: t('remove') };
  const titles = targets.map((target) => app.nameOf(target));
  const rows = targets.map((target, i) => {
    const { button, intervalMs, place } = target;
    const title = titles[i] ?? '';
    const x = String(Math.round(place.point.x));
    const y = String(Math.round(place.point.y));
    // Only what is different from the profile, or from another one with the same name.
    const detail = [
      button && button !== p.button && t(`click.${button}`),
      intervalMs !== null && app.rate(intervalMs),
      titles.indexOf(title) !== titles.lastIndexOf(title) && t('target.spot', { x, y }),
    ];
    return row(
      i,
      targets.length,
      mouse(button ?? p.button, 21),
      sentence(title),
      detail.filter(Boolean).join(', '),
      tools,
      () => app.open(target),
      (to) => app.move(targets, i, to),
      () => remove(app, target),
    );
  });
  const add = big('add-target', t('targets.add'), picture('plus', 44), () => app.pick());
  add.disabled = targets.length >= LIMITS.targets;
  return { body: rows, dock: [false, add] };
}

/** Its steps have nothing to click any more. At the pointer they never needed it. */
function remove(app: App, target: Target) {
  const { profile: p, t } = app;
  const { sequence, at } = p;
  const { id } = target;
  const mine = sequence.steps.some((step) => step.kind === 'click' && step.targetId === id);
  const stay = at === 'pointer' || !mine;
  app.confirm(t(stay ? 'target.remove' : 'deleteTarget'), () =>
    app.edit(() => {
      p.targets = p.targets.filter((item) => item.id !== id);
      sequence.steps = sequence.steps.flatMap((step) => {
        if (step.kind !== 'click' || step.targetId !== id) return [step];
        return stay ? [{ ...step, targetId: null }] : [];
      });
    }),
  );
}

/** What one target does. Each change counts at once, so that Try shows it. */
export function targetPage(app: App, target: Target): Page {
  const { t, profile: p, busy } = app;
  // Only the left button can press a control.
  const other = target.place.control && (target.button ?? p.button) === 'left';
  const change = (values: Partial<Own>) => app.edit(() => Object.assign(target, values));
  const place = door(
    'repick',
    picture('window'),
    sentence(app.nameOf(target)),
    () => app.pick(target, target.way),
    picture('aim', 22),
  );
  place.title = t('again.place');
  const ways = (['auto', 'press', 'point'] as const).map((way) => [way, t(`way.${way}`)] as const);
  const how = names<Way>('way', t('way'), target.way, ways, (way) =>
    app.edit(() => {
      target.way = way;
    }),
  );
  return {
    body: [
      lock(
        el(
          'div',
          'list',
          place,
          kindsOf(app, target, p.button, p.intervalMs, change),
          ...timing(app, target, p.intervalMs, change, app.number),
          other && item(picture('tap'), t('way'), how),
        ),
        busy,
      ),
    ],
    dock: [
      false,
      big('try', t('try'), picture('tap', 42), () => app.attempt(target.id)),
      round('remove', t('remove'), picture('trash', 28), () => remove(app, target)),
    ],
  };
}

/** What a target or a step has of its own. Without it, it does what the others do. */
export interface Own {
  button: Button | null;
  intervalMs: number | null;
}

/** The four clicks, each as the mouse that makes it. */
export function kindsOf(
  { t }: App,
  { button, intervalMs }: Own,
  usual: Button,
  usualMs: number,
  change: (values: Own) => void,
) {
  const options = buttons.map((value) => ({
    ...{ value, title: t(value), art: mouse(value, 24) },
  }));
  return pictures<Button>(
    'edit',
    t('button'),
    button ?? usual,
    options,
    (name) => {
      // A double click needs more time than a click, so it may need a speed of its own.
      const now = intervalMs ?? usualMs;
      const least = paced(name, now);
      const own = least === now ? intervalMs : least;
      change({ button: name === usual ? null : name, intervalMs: own });
    },
    true,
  );
}

/** Whether it has a speed of its own, and which one. */
export function timing(
  app: App,
  item: Own,
  usualMs: number,
  change: (values: Pick<Own, 'intervalMs'>) => void,
  wire: Wire,
) {
  const { t, profile: p } = app;
  const { intervalMs } = item;
  const own = toggle('timing', hare(), t('own.speed'), intervalMs !== null, (on) =>
    change({ intervalMs: on ? usualMs : null }),
  );
  if (intervalMs === null) return [own];
  const accept = (ms: number) => {
    item.intervalMs = ms;
  };
  const field = rateField(app, 'edit-speed', p.unit, intervalMs, accept, wire);
  const unit = t(`unit.${p.unit}`);
  return [own, stepper(field, [t('decrease'), t('increase')], { suffix: '-speed', unit })];
}
