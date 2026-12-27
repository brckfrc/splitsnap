import Constants from 'expo-constants';
import { useEffect, useMemo } from 'react';
import { AppState } from 'react-native';

import { refreshAppConfig } from '@/services/app-config';
import { useAppConfigStore } from '@/stores/app-config-store';
import { parseBuildNumber, resolveAppGate, shouldRefreshConfig, type AppGate } from '@/utils/app-config';

export const APP_STORE_URL = 'https://apps.apple.com/app/id6774394620';

const MAX_AGE_MS = 6 * 60 * 60 * 1000;

// An over-the-air update does not change it, so it identifies the store build.
const installedBuild = parseBuildNumber(Constants.platform?.ios?.buildNumber);

export function useAppGate(): AppGate {
  const config = useAppConfigStore((s) => s.config);
  return useMemo(() => resolveAppGate(config, installedBuild), [config]);
}

/** Asks at launch and when the app comes back after a while. Mount once, at the root. */
export function useAppConfigRefresh() {
  useEffect(() => {
    void refreshAppConfig();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      const { config, checkedAt } = useAppConfigStore.getState();
      const gate = resolveAppGate(config, installedBuild);
      if (shouldRefreshConfig(gate, checkedAt, Date.now(), MAX_AGE_MS)) void refreshAppConfig();
    });
    return () => subscription.remove();
  }, []);
}
