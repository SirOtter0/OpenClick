// How fast it clicks: a line between a turtle and a hare, and the exact number.
import { LIMITS } from '../../../src/core/model';
import type { Unit } from '../../../src/core/model';
import { toCps } from '../../../src/core/validate';
import { el, identify, label, numeric, rounded } from '../../../src/ui/dom';
import type { App } from './app';
import { along, done, intervalOf, markOf, rateOf, scales } from './model';
import { alive, fill, pictures, stepper, tool } from './parts';
import type { Wire } from './parts';
import { hare, turtle } from './pictures';

export function speedLine(app: App) {
  const { profile: p, t } = app;
  const now = () => rateOf(p.unit, done(p).intervalMs);
  const marks = () => scales[p.unit];
  const set = (rate: number) => app.edit(() => app.pace(intervalOf(p.unit, rate)), false);
  // The hare is on the right. With seconds between the clicks that is the smallest number.
  const end = () => marks().length - 1;
  const place = (at: number) => (p.unit === 'cps' ? at : end() - at);
  const step = (by: 1 | -1) => () =>
    set(along(marks(), now(), p.unit === 'cps' ? by : by > 0 ? -1 : 1));
  const slider = identify('rate-slider', label(el('input'), t('speed')));
  slider.type = 'range';
  slider.oninput = () => set(marks()[place(slider.valueAsNumber)] ?? now());
  alive(slider, () => {
    slider.max = String(end());
    slider.value = String(place(markOf(marks(), now())));
    slider.style.setProperty('--at', String(slider.valueAsNumber / end()));
    slider.setAttribute('aria-valuetext', app.rate(done(p).intervalMs));
  });
  return el(
    'div',
    'speed',
    tool('slower', t('slower'), turtle(), step(-1)),
    slider,
    tool('faster', t('faster'), hare(), step(1)),
  );
}

/** The number as it is, and the two ways to say it. */
export function speedSheet(app: App) {
  const { profile: p, t } = app;
  const body = el('div', 'set');
  const show = () => {
    const accept = (ms: number) => app.pace(ms);
    const field = rateField(app, 'speed', p.unit, done(p).intervalMs, accept, app.number);
    const change = (unit: Unit) => {
      app.edit(() => {
        p.unit = unit;
      }, false);
      show();
    };
    const units = (['cps', 'ms'] as const).map((value) => ({
      ...{ value, title: t(`by.${value}`), art: t(`unit.${value}`) },
    }));
    fill(body, [
      pictures<Unit>('unit', t('speed'), p.unit, units, change),
      stepper(field, [t('decrease'), t('increase')]),
    ]);
  };
  show();
  app.modal({ title: t('speed'), body, light: true });
  document.getElementById('speed')?.focus();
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
  return wire(numeric(id, t(`by.${unit}`), value, least, high, 'any'), (rate) =>
    accept(intervalOf(unit, rate)),
  );
}
