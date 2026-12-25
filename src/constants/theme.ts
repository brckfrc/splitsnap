/**
 * App theme: design tokens from the Figma prototype's figma_template/src/styles/theme.css
 * (archived: https://github.com/brckfrc/splitsnap-archive) + layout constants.
 */

import { Radii, type TokenScheme } from '@/theme/tokens';

export { Radii };

export type AppThemeColors = TokenScheme;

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
