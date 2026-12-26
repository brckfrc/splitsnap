import { describe, expect, it, jest } from '@jest/globals';

import { en } from '@/i18n/en';
import { tr } from '@/i18n/tr';

jest.mock('@/services/emoji-map-service', () => ({ getEmojiMap: () => ({}) }));

type Entry = { path: string; value: unknown };

function entries(node: object, path = ''): Entry[] {
  return Object.entries(node).flatMap(([key, value]) => {
    const here = path ? `${path}.${key}` : key;
    return typeof value === 'object' && value !== null ? entries(value, here) : [{ path: here, value }];
  });
}

const turkish = entries(tr);
const english = entries(en);

/** The text itself, or what a function makes of recognisable values. */
function render({ value }: Entry, args: unknown[] = ['<a>', '<b>', '<c>', '<d>']): string {
  return typeof value === 'function' ? (value as (...values: unknown[]) => string)(...args) : String(value);
}

describe('dictionaries', () => {
  it('have the same keys in the same order', () => {
    expect(english.map((entry) => entry.path)).toEqual(turkish.map((entry) => entry.path));
  });

  it('have no empty text, except beside a styled part', () => {
    for (const entry of [...turkish, ...english]) {
      if (/\.(before|after)$/.test(entry.path)) continue;
      expect([entry.path, render(entry).trim()]).not.toEqual([entry.path, '']);
    }
  });

  it('show the same values in both languages', () => {
    const values = (text: string) => [...new Set(text.match(/<[a-d]>/g) ?? [])].sort();
    turkish.forEach((entry, i) => {
      expect([entry.path, values(render(english[i]))]).toEqual([entry.path, values(render(entry))]);
    });
  });

  it('leave no Turkish in the English texts', () => {
    const leftovers = english.map((entry) => render(entry)).filter((text) => /[çğıöşüÇĞİÖŞÜ]/.test(text));
    expect(leftovers).toEqual([]);
  });

  it('count in English', () => {
    expect(en.common.people(1)).toBe('1 person');
    expect(en.common.people(3)).toBe('3 people');
    expect(en.dates.daysAgo(2)).toBe('2 days ago');
  });
});

describe('the app in English', () => {
  it('formats money and dates, and explains errors, in English', () => {
    jest.isolateModules(() => {
      /* eslint-disable @typescript-eslint/no-require-imports */
      require('react-native').Settings.set({ AppleLanguages: ['en-TR', 'tr-TR'] });
      const { language } = require('@/i18n') as typeof import('@/i18n');
      const format = require('@/utils/format') as typeof import('@/utils/format');
      const { apiErrorMessage } = require('@/utils/api-errors') as typeof import('@/utils/api-errors');
      const { parseAmount, validateEmail } = require('@/utils/validation') as typeof import('@/utils/validation');
      /* eslint-enable @typescript-eslint/no-require-imports */

      expect(language).toBe('en');
      expect(format.formatCurrencyTry(1234.5)).toBe('₺1,234.5');
      expect(format.formatCurrency(1234.5, 'USD')).toBe('$1,234.5');
      expect(format.formatShortDate('2026-12-25T10:00:00')).toBe('25 Dec 2026');
      expect(format.formatRelativeDay('2026-12-24T23:00:00', new Date('2026-12-25T01:00:00'))).toBe('Yesterday');
      expect(apiErrorMessage(new Error('empty_title'), '')).toBe('Enter a title for the expense.');
      expect(validateEmail('')).toBe('Enter your email address.');
      // What the app prints can be typed back in.
      expect(parseAmount('1,234.50')).toBe(1234.5);
    });
  });
});
