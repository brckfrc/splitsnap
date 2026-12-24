/**
 * App theme: design tokens from the Figma prototype's figma_template/src/styles/theme.css
 * (archived: https://github.com/brckfrc/splitsnap-archive) + layout constants.
 */

import { Radii, type TokenScheme } from '@/theme/tokens';

export { Radii };

export type AppThemeColors = TokenScheme & {
  /** @deprecated use foreground */
  text: string;
  /** @deprecated use mutedForeground */
  textSecondary: string;
  /** @deprecated use muted */
  backgroundElement: string;
  /** @deprecated use accent */
  backgroundSelected: string;
};

export function extendLegacy(tokens: TokenScheme): AppThemeColors {
  return {
    ...tokens,
    text: tokens.foreground,
    textSecondary: tokens.mutedForeground,
    backgroundElement: tokens.muted,
    backgroundSelected: tokens.accent,
  };
}

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 12,
  four: 16,
  five: 24,
  six: 32,
  seven: 48,
} as const;
