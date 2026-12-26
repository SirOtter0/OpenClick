import type { Locale } from '../../../src/core/model';
import { translate } from '../../../src/i18n/strings';
import type { Key } from '../../../src/i18n/strings';
import words from '../../shared/words.json';

type Own = keyof typeof words;
export type Word = Own | Key;
/** The words that are others for exactly one. */
export type Counted = { [W in Own]: `${W}.one` extends Own ? W : never }[Own];
type Values = Readonly<Record<string, string>>;

const own: Readonly<Record<string, readonly string[]>> = words;

/** The words of this program win over those of the extension. `{name}` is replaced. */
export function say(locale: Locale, word: Word, values: Values = {}): string {
  const text = own[word]?.[['en', 'es', 'ca'].indexOf(locale)] ?? translate(locale, word as Key);
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole);
}

/** One is not some. The hole `{n}` stays open, because the number may have its own field. */
export function counted(locale: Locale, word: Counted, n: number, values?: Values): string {
  return say(locale, n === 1 ? `${word}.one` : word, values);
}

/** A text as a field and its words show it, and as people read it. */
export interface Phrase {
  open: string;
  full: string;
}
export function some(locale: Locale, word: Counted, n: number, values?: Values): Phrase {
  const open = counted(locale, word, n, values);
  return { open, full: open.replace('{n}', number(locale, n)) };
}

const formats = new Map<string, Intl.NumberFormat>();
/** A number as people write it in this language. */
export function number(locale: Locale, n: number): string {
  const small = n < 1;
  const name = locale + String(small);
  const digits = small ? { maximumSignificantDigits: 3 } : { maximumFractionDigits: 2 };
  const format =
    formats.get(name) ?? new Intl.NumberFormat(locale, { useGrouping: 'always', ...digits });
  formats.set(name, format);
  return format.format(n);
}

/** The same words at the start of a line. */
export const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
