import { describe, expect, it, jest } from '@jest/globals';

import { formatCurrency, formatCurrencyTry, formatRelativeDay, guessCategoryEmoji } from '@/utils/format';

jest.mock('@/services/emoji-map-service', () => ({ getEmojiMap: () => ({}) }));

describe('in Turkish', () => {
  it('formats money and days', () => {
    expect(formatCurrencyTry(1234.5)).toBe('₺1.234,5');
    expect(formatCurrencyTry(-1500)).toBe('-₺1.500');
    expect(formatCurrencyTry(0)).toBe('₺0');
    expect(formatCurrency(10, 'EUR')).toBe('€10');
    expect(formatCurrency(10, 'CHF')).toBe('CHF 10');
    expect(formatRelativeDay('2026-12-22T10:00:00', new Date('2026-12-25T10:00:00'))).toBe('3 gün önce');
  });
});

describe('guessCategoryEmoji', () => {
  it('knows Turkish and English titles', () => {
    expect(guessCategoryEmoji('Akşam yemeği')).toBe('🍔');
    expect(guessCategoryEmoji('Dinner with Mert')).toBe('🍔');
    expect(guessCategoryEmoji('Electricity bill')).toBe('🏠');
    expect(guessCategoryEmoji('Doğalgaz')).toBe('🏠');
  });

  it('prefers the English word over a Turkish keyword inside it', () => {
    // "ev" is in "seven" and "event", "su" in "subscription".
    expect(guessCategoryEmoji('Event tickets')).toBe('🎮');
    expect(guessCategoryEmoji('Music subscription')).toBe('🎮');
  });

  it('does not look for English words inside Turkish ones', () => {
    // "bus" is in "Busra".
    expect(guessCategoryEmoji('Busra hediye')).toBe('📝');
    expect(guessCategoryEmoji('')).toBe('📝');
  });
});
