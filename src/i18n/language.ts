import { reloadAppAsync } from 'expo';
import { Settings } from 'react-native';

export const LANGUAGES = [
  { code: 'tr', name: 'Türkçe' },
  { code: 'en', name: 'English' },
] as const;

export type Language = (typeof LANGUAGES)[number]['code'];

/** Where iOS keeps the languages in order of preference, for the phone and for a single app. */
const PREFERRED_LANGUAGES_KEY = 'AppleLanguages';

/**
 * The first of the user's languages that the app speaks ("en-TR" counts as
 * English). Someone who prefers neither gets English, which matches
 * `CFBundleDevelopmentRegion` in `app.json`: iOS picks the language of its own
 * dialogs by the same rule.
 */
export function pickLanguage(preferred: unknown): Language {
  if (Array.isArray(preferred)) {
    for (const tag of preferred) {
      const code = typeof tag === 'string' ? tag.toLowerCase().split(/[-_]/)[0] : '';
      const match = LANGUAGES.find((language) => language.code === code);
      if (match) return match.code;
    }
  }
  return 'en';
}

export function readLanguage(): Language {
  return pickLanguage(Settings.get(PREFERRED_LANGUAGES_KEY));
}

/**
 * Saves the choice where iOS keeps its own per-app language, so Settings →
 * SplitSnap → Language and the app never disagree, then restarts the
 * JavaScript side: the texts are chosen once, when the app starts.
 */
export async function changeLanguage(language: Language): Promise<void> {
  Settings.set({ [PREFERRED_LANGUAGES_KEY]: [language] });
  // The write runs on its own native queue and does not report back.
  await new Promise((resolve) => setTimeout(resolve, 100));
  await reloadAppAsync('language changed');
}
