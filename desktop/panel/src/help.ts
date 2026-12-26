import { el } from '../../../src/ui/dom';
import type { App } from './app';
import { namesOf } from './keys';
import type { Page } from './parts';
import { pic } from './parts';
import { picture } from './pictures';

export function help({ library, locale, t }: App): Page {
  const { stop, toggle } = library.keys;
  const keys = namesOf(locale, stop);
  const notes = [
    ['window', 'help.click', 'help.click.text'],
    ['pointer', 'help.pointer', 'help.pointer.text'],
    ['cover', 'help.window', 'help.window.text'],
    ['stop', 'stop', 'help.stop.text'],
    ['text', 'help.type', 'help.type.text'],
    ['tally', 'help.count', 'help.count.text'],
    ['globe', 'help.online', 'help.online.text'],
    ['shield', 'privacy', 'help.privacy.text'],
  ] as const;
  return {
    body: notes.map(([art, title, text]) => {
      const own = title === 'help.pointer' && toggle;
      const more = own ? ' ' + t('help.pointer.keys', { keys: namesOf(locale, toggle) }) : '';
      const words = el('p', '', t(text, { keys }) + more);
      return el('section', '', el('h2', '', pic(picture(art)), t(title)), words);
    }),
  };
}
