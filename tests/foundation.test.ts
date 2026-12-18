import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';

describe('manifest localization', () => {
  const keys = ['description', 'toggle', 'stop', 'pick'].sort();
  for (const lang of ['en', 'es', 'ca'])
    it('covers ' + lang, () => {
      const strings = JSON.parse(
        readFileSync('public/_locales/' + lang + '/messages.json', 'utf8'),
      ) as Record<string, { message: string }>;
      expect(Object.keys(strings).sort()).toEqual(keys);
      expect(Object.values(strings).every((s) => s.message.trim().length > 0)).toBe(true);
    });
});
