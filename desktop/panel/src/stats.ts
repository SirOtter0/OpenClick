// The counter: large during a run, one line after it, and everything about it on its own screen.
import type { Snapshot } from '../../../src/core/engine';
import { btn, el, icon, identify } from '../../../src/ui/dom';
import type { Child } from '../../../src/ui/dom';
import type { App } from './app';
import { clock } from './model';
import { alive, quiet, tell } from './parts';
import type { Page } from './parts';
import { counted, number } from './words';
import type { Word } from './words';

export function meter(app: App): Child {
  const { report, busy, locale, t } = app;
  if (!report || (!busy && !report.stats.actions)) return false;
  const count = identify('stat-actions', el('b'));
  const rest = identify('stat-elapsed', el('span'));
  const button = btn('', () => app.go('stats'), 'counter');
  button.title = t('details');
  button.append(count, ' ', rest, icon('next', 11));
  const node = el('div', busy ? 'meter' : 'meter over', identify('statistics', button));
  return alive(node, () => {
    const stats = app.report?.stats;
    if (!stats) return;
    const { actions, elapsedMs, remainingDelayMs } = stats;
    const wait = Math.ceil(remainingDelayMs / 1000);
    const text = number(locale, wait || actions);
    tell(count, text);
    tell(
      rest,
      wait
        ? counted(locale, 'count.wait', wait)
        : counted(locale, 'count.time', actions, { time: clock(elapsedMs) }),
    );
    // The figure gets smaller as it gets longer. This is its width for a letter of 1 px.
    const digits = text.replace(/\D/g, '').length;
    const wide = digits * 0.525 + (text.length - digits) * 0.1875;
    node.style.setProperty('--wide', String(wide));
  });
}

/** What the engine has measured. */
export function details(app: App): Page {
  const { locale, t, profile } = app;
  const ms = (value: number) => number(locale, value) + ' ms';
  const rate = (value: number) => t('stat.cps', { n: number(locale, value) });
  const all: [title: Word, read: (stats: Snapshot) => string][] = [
    ['stat.clicks', ({ actions }) => number(locale, actions)],
    ['stat.time', ({ elapsedMs }) => clock(elapsedMs)],
    ['stat.real', ({ effectiveCps }) => rate(effectiveCps)],
    ['stat.asked', ({ requestedCps }) => rate(requestedCps)],
    ['stat.mean', ({ meanLagMs }) => ms(meanLagMs)],
    ['stat.peak', ({ maxLagMs }) => ms(maxLagMs)],
  ];
  if (profile.mode === 'sequence') all.push(['stat.loops', ({ loops }) => number(locale, loops)]);
  const pairs = all.flatMap(([title, read]) => {
    const value = el('dd');
    alive(value, () => {
      const stats = app.report?.stats;
      if (stats) tell(value, read(stats));
    });
    return [el('dt', '', t(title)), value];
  });
  return {
    body: [
      el('dl', '', ...pairs),
      el('p', 'note', t('stat.note')),
      quiet('reset', t('stat.reset'), () => app.act('reset')),
    ],
  };
}
