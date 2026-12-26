import { strings } from '@/i18n';

export type AppVersionInput = {
  version: string | null | undefined;
  buildNumber: string | null | undefined;
  updateId: string | null | undefined;
  isEmbeddedLaunch: boolean;
};

/** Short prefix of `Updates.updateId` shown in the version label (e.g. `a1b2c3`). */
export const SHORT_UPDATE_ID_LENGTH = 6;

/**
 * Formats the user-visible version label:
 *   - embedded bundle: `sürüm 1.4.0 (21)`
 *   - OTA update:      `sürüm 1.4.0 (21) · güncelleme a1b2c3`
 */
export function formatAppVersionLabel(input: AppVersionInput): string {
  const version = input.version?.trim() || '0.0.0';
  const build = input.buildNumber?.trim();
  const base = strings.common.version(version, build);

  const rawUpdateId = input.updateId?.trim();
  if (!input.isEmbeddedLaunch && rawUpdateId) {
    const shortId = rawUpdateId.slice(0, SHORT_UPDATE_ID_LENGTH).toLowerCase();
    return `${base} · ${strings.common.update(shortId)}`;
  }

  return base;
}
