import { el, hint } from '../../../src/ui/dom';
import type { App } from './app';
import { namesOf } from './keys';

export function help(app: App) {
  const { library, locale, t } = app;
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
  return el(
    'section',
    'scroll stack padded',
    ...notes.map(([title, text]) =>
      el('div', 'stack tight', el('h2', '', t(title)), hint(t(text, { keys }))),
    ),
  );
}
