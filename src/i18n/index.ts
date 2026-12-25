import { en } from '@/i18n/en';
import { readLanguage } from '@/i18n/language';
import { tr, type Strings } from '@/i18n/tr';

/** Fixed for as long as the app runs, so constants outside components may use it too. */
export const language = readLanguage();

export const strings: Strings = language === 'tr' ? tr : en;
