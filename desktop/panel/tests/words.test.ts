import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { fromCps, interval } from '../../../src/core/validate';
import { translate } from '../../../src/i18n/strings';
import words from '../../shared/words.json';
import { counted, say, sentence } from '../src/words';

const all = Object.entries<string[]>(words);
const marks = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();

test('every word is there in the three languages, with the same values in it', () => {
  for (const [key, texts] of all) {
    expect(texts, key).toHaveLength(3);
    for (const text of texts) {
      expect(text.trim(), key).toBe(text);
      expect(text, key).not.toBe('');
      expect(marks(text), key).toEqual(marks(texts[0] ?? ''));
    }
  }
});

test('one is not some', () => {
  for (const [key, texts] of all) {
    const one = all.find(([other]) => other === key + '.one');
    // The number has a hole in both, because it may have a field of its own. Rust has only
    // clicks to count, and fills them in.
    if (one && key !== 'clicks') expect(one[1].map(marks), key).toEqual(texts.map(marks));
  }
  expect(counted('es', 'rate.cps', 10)).toBe('{n} veces por segundo');
  expect(counted('es', 'rate.cps', 1)).toBe('{n} vez por segundo');
  expect(counted('ca', 'limit.duration', 0.5)).toBe('durant {n} minuts');
  expect(counted('en', 'count.time', 1, { time: '0:01' })).toBe('click in 0:01');
});

test('whatever can be chosen has a name in a sentence too', () => {
  const kinds = (start: string) =>
    all.filter(([key]) => key.startsWith(start)).map(([key]) => key.slice(start.length));
  expect(kinds('a.')).toEqual(kinds('kind.'));
  expect(sentence('un botón de Google Chrome')).toBe('Un botón de Google Chrome');
  expect(sentence('')).toBe('');
});

test('the program in Rust asks only for words that exist', () => {
  const folders = ['../../app/src', '../../engine/src'].map((name) =>
    join(import.meta.dirname, name),
  );
  const files = folders
    .filter(existsSync)
    .flatMap((folder) => readdirSync(folder).map((name) => join(folder, name)));
  const code = files.map((name) => readFileSync(name, 'utf8')).join('\n');
  const asked = [...code.matchAll(/\bsay\(\s*"([^"]+)"/g)].map((match) => match[1] ?? '');
  expect(asked.length).toBeGreaterThan(5);
  expect(asked.filter((key) => !(key in words))).toEqual([]);
});

test('what both programs say has the same words in both', () => {
  const both = ['RUNNING', 'PAUSED', 'IDLE', 'pause', 'resume', 'stop'] as const;
  for (const key of both) {
    const texts = (['en', 'es', 'ca'] as const).map((locale) => translate(locale, key));
    expect(words[key]).toEqual(texts);
  }
});

test('its own words win, and the others are those of the extension', () => {
  expect(say('es', 'IDLE')).toBe('Inactivo');
  expect(say('ca', 'stop')).toBe('Atura');
  expect(say('en', 'storage')).toMatch(/antivirus/);
  expect(say('es', 'closed.keys', { keys: 'Ctrl + Mayús + F8' })).toContain('Ctrl + Mayús + F8 lo');
});

test('a hundred clicks a second is the most', () => {
  expect(fromCps(100)).toBe(10);
  expect(() => fromCps(101)).toThrow();
  expect(interval(10)).toBe(10);
  expect(() => interval(9.9)).toThrow();
});
