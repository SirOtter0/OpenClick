import type { Locale } from '../../../src/core/model';
import { translate } from '../../../src/i18n/strings';
import type { Key } from '../../../src/i18n/strings';
import words from '../../shared/words.json';

export type Word = keyof typeof words | Key;

const own: Readonly<Record<string, readonly string[]>> = words;

/** The words of this program win over those of the extension. `{name}` is replaced. */
export function say(locale: Locale, word: Word, values: Record<string, string> = {}): string {
  const text = own[word]?.[['en', 'es', 'ca'].indexOf(locale)] ?? translate(locale, word as Key);
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole);
}
