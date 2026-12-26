import { el } from '../../../src/ui/dom';
import { rust } from './bridge';
import type { Opening } from './bridge';
import { big, round } from './parts';
import { picture } from './pictures';
import { say } from './words';
import type { Word } from './words';

const reasons = { damaged: 'damagedHelp', newer: 'newerHelp', storage: 'unreadableHelp' } as const;

/** Only a file that was read and rejected may be replaced. The others can still be good. */
export function recovery(root: HTMLElement, opening: Opening | null, open: () => void): void {
  const locale = opening?.system ?? 'en';
  const t = (word: Word) => say(locale, word);
  const issue = opening?.issue ?? 'storage';
  const recover = () => {
    rust.recover().then(open, open);
  };
  document.documentElement.lang = locale;
  const dock = el(
    'div',
    'dock',
    el('span'),
    big('again', t('again'), picture('loop', 44), open),
    issue === 'damaged' && round('recover', t('recover'), picture('plus', 28), recover),
  );
  const shell = el(
    'div',
    'shell',
    el('div', 'body trouble', el('h1', '', t('damaged')), el('p', '', t(reasons[issue]))),
    el('footer', '', dock),
  );
  shell.dataset.face = 'rest';
  root.replaceChildren(shell);
}
