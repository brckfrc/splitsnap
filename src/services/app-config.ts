import { language } from '@/i18n';
import { useAppConfigStore } from '@/stores/app-config-store';
import { parseAppConfig } from '@/utils/app-config';

const PRODUCTION_API_URL = 'https://api.splitsnap.borak.dev';
const APP_CONFIG_URL = 'https://splitsnap.borak.dev/app-config.json';
const REQUEST_TIMEOUT_MS = 3000;

/**
 * The file describes production, so only an app that talks to production reads
 * it: the local stack and staging builds carry other build numbers and must not
 * be blocked by it. `EXPO_PUBLIC_APP_CONFIG_URL` points a development build at a
 * local file to try the screens.
 */
export const appConfigUrl: string | null =
  process.env.EXPO_PUBLIC_APP_CONFIG_URL ||
  (process.env.EXPO_PUBLIC_SUPABASE_URL === PRODUCTION_API_URL ? APP_CONFIG_URL : null);

/**
 * Asks the website once. Any failure (offline, slow, not found, not JSON) keeps
 * the last answer and reports `false`; it is never shown to the user.
 */
export async function refreshAppConfig(): Promise<boolean> {
  if (!appConfigUrl) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(appConfigUrl, {
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
      signal: controller.signal,
    });
    if (!response.ok) return false;
    const config = parseAppConfig(await response.json(), language);
    if (!config) return false;
    useAppConfigStore.getState().setConfig(config, Date.now());
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
