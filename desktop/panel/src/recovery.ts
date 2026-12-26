import { btn, el, hint, identify } from '../../../src/ui/dom';
import { rust } from './bridge';
import type { Opening } from './bridge';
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
  root.replaceChildren(
    el(
      'div',
      'shell',
      el(
        'section',
        'recovery stack padded',
        el('h1', '', t('damaged')),
        hint(t(reasons[issue])),
        identify('again', btn(t('again'), open, 'primary', 'reset')),
        issue === 'damaged' && identify('recover', btn(t('recover'), recover, 'outline', 'plus')),
      ),
    ),
  );
}
