import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { zustandMMKVStorage } from '@/lib/storage';
import type { AppConfig } from '@/utils/app-config';

type AppConfigState = {
  config: AppConfig | null;
  /** When the website last answered (ms since epoch). */
  checkedAt: number | null;
  /** The newest build whose "update available" banner the user closed. */
  dismissedBuild: number | null;
  setConfig: (config: AppConfig, checkedAt: number) => void;
  dismissUpdate: (build: number) => void;
};

/**
 * The last answer from `app-config.json`, kept on the device so that a blocked
 * build stays blocked without a connection. Not tied to an account: signing out
 * does not clear it.
 */
export const useAppConfigStore = create<AppConfigState>()(
  persist(
    (set) => ({
      config: null,
      checkedAt: null,
      dismissedBuild: null,
      setConfig: (config, checkedAt) => set({ config, checkedAt }),
      dismissUpdate: (build) => set({ dismissedBuild: build }),
    }),
    {
      name: 'splitsnap-app-config',
      version: 1,
      storage: createJSONStorage(() => zustandMMKVStorage),
      // Maintenance is never remembered: it ends without this device hearing
      // about it, and a stored text would keep an offline user out for nothing.
      partialize: (state) => ({
        config: state.config ? { ...state.config, maintenance: null } : null,
        checkedAt: state.checkedAt,
        dismissedBuild: state.dismissedBuild,
      }),
    },
  ),
);
