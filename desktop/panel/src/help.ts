import { el } from '../../../src/ui/dom';
import type { App } from './app';
import { namesOf } from './keys';
import type { Page } from './parts';

export function help({ library, locale, t }: App): Page {
  const keys = namesOf(locale, library.keys.stop);
  const notes = [
    ['help.click', 'help.click.text'],
    ['help.window', 'help.window.text'],
    ['stop', 'help.stop.text'],
    ['help.type', 'help.type.text'],
    ['help.count', 'help.count.text'],
    ['help.online', 'help.online.text'],
    ['privacy', 'help.privacy.text'],
  ] as const;
  return {
    body: notes.map(([title, text]) =>
      el('section', '', el('h2', '', t(title)), el('p', '', t(text, { keys }))),
    ),
  };
}
