import type { AppThemeColors } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { DarkTokens, LightTokens } from '@/theme/tokens';

/** The colour tokens for the user's theme choice, or the system theme. */
export function useTheme(): AppThemeColors {
  return useColorScheme() === 'dark' ? DarkTokens : LightTokens;
}
