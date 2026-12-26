// The counter: large during a run, a small button after it, and everything about it on its own
// screen.
import type { Snapshot } from '../../../src/core/engine';
import { btn, el, identify } from '../../../src/ui/dom';
import type { App } from './app';
import { clock } from './model';
import { alive, tell } from './parts';
import type { Page } from './parts';
import { picture } from './pictures';
import type { Picture } from './pictures';
import { width } from './scene';
import { counted, number } from './words';
import type { Word } from './words';

export function counter(app: App) {
  const { locale } = app;
  const count = identify('stat-actions', el('b'));
  const rest = identify('stat-elapsed', el('span'));
  const node = el('p', 'counter', count, ' ', rest);
  return alive(node, () => {
    const stats = app.report?.stats;
    if (!stats) return;
    const { actions, elapsedMs, remainingDelayMs } = stats;
    const wait = Math.ceil(remainingDelayMs / 1000);
    const text = number(locale, wait || actions);
    tell(count, text);
    tell(rest, wait ? counted(locale, 'count.wait', wait) : clock(elapsedMs));
    // The figure gets smaller as it gets longer.
    node.style.setProperty('--wide', String(width(text)));
  });
}

/** "1,284 clicks in 2:08", as long as nothing else has run. */
export function result({ report, busy, locale }: App): string {
  const stats = report?.stats;
  if (!stats?.actions || busy) return '';
  const time = clock(stats.elapsedMs);
  return `${number(locale, stats.actions)} ${counted(locale, 'count.time', stats.actions, { time })}`;
}
export function resultButton(app: App, text: string) {
  const button = btn('', () => app.go('stats'), 'pill');
  button.append(picture('chart', 18), el('span', '', text));
  button.title = app.t('details');
  return identify('statistics', button);
}

/** What the engine has measured. */
export function details(app: App): Page {
  const { locale, t, profile } = app;
  const ms = (value: number) => number(locale, value) + ' ms';
  const rate = (value: number) => `${number(locale, value)} ${t('unit.cps')}`;
  const all: [art: Picture, title: Word, read: (stats: Snapshot) => string][] = [
    ['tally', 'stat.clicks', ({ actions }) => number(locale, actions)],
    ['clock', 'stat.time', ({ elapsedMs }) => clock(elapsedMs)],
    ['chart', 'stat.real', ({ effectiveCps }) => rate(effectiveCps)],
    ['glass', 'stat.mean', ({ meanLagMs }) => ms(meanLagMs)],
    ['glass', 'stat.peak', ({ maxLagMs }) => ms(maxLagMs)],
  ];
  if (profile.mode === 'sequence')
    all.push(['loop', 'stat.loops', ({ loops }) => number(locale, loops)]);
  const pairs = all.map(([art, title, read]) => {
    const value = el('dd');
    alive(value, () => {
      const stats = app.report?.stats;
      if (stats) tell(value, read(stats));
    });
    return el('div', 'item', el('dt', '', el('span', 'pic', picture(art)), t(title)), value);
  });
  return {
    body: [
      el('dl', 'list', ...pairs),
      el('p', 'note', t('stat.note')),
      identify(
        'reset',
        btn(t('stat.reset'), () => app.act('reset'), 'plain'),
      ),
    ],
  };
}
