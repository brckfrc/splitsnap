import { describe, expect, it, jest } from '@jest/globals';
import { reloadAppAsync } from 'expo';
import { Settings } from 'react-native';

import { changeLanguage, pickLanguage, readLanguage } from '@/i18n/language';

jest.mock('expo', () => ({ reloadAppAsync: jest.fn(() => Promise.resolve()) }));

describe('pickLanguage', () => {
  it('takes the first language the app speaks', () => {
    expect(pickLanguage(['tr-TR', 'en-US'])).toBe('tr');
    expect(pickLanguage(['en-TR', 'tr-TR'])).toBe('en');
    expect(pickLanguage(['de-DE', 'tr-TR', 'en-GB'])).toBe('tr');
    expect(pickLanguage(['en'])).toBe('en');
    expect(pickLanguage(['TR_tr'])).toBe('tr');
  });

  it('falls back to English, like the dialogs of iOS', () => {
    expect(pickLanguage(['de-DE', 'fr-FR'])).toBe('en');
    // A language whose code only starts with the same letters.
    expect(pickLanguage(['trv-TW', 'enm'])).toBe('en');
    for (const nothing of [undefined, null, [], 'tr', [42]]) {
      expect(pickLanguage(nothing)).toBe('en');
    }
  });
});

describe('changeLanguage', () => {
  it('writes the iOS setting first and restarts the app afterwards', async () => {
    expect(readLanguage()).toBe('tr');
    let atRestart: string | undefined;
    jest.mocked(reloadAppAsync).mockImplementationOnce(async () => {
      atRestart = readLanguage();
    });
    await changeLanguage('en');
    expect(Settings.get('AppleLanguages')).toEqual(['en']);
    expect(atRestart).toBe('en');
  });
});
