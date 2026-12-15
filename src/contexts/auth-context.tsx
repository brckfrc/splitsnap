import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import {
  getSession,
  mapUser,
  SIGN_OUT_TIMEOUT_MS,
  signOut as authSignOut,
  signOutGoogleBestEffort,
  subscribeAuth,
} from '@/services/auth';
import { settleWithin } from '@/utils/async';
import type { AppAuthUser } from '@/services/auth';
import { stopExpensesBackgroundSync } from '@/services/expenses-sync';
import { stopGroupsBackgroundSync, syncGroupsForSessionUser } from '@/services/groups-sync';
import { clearSplitSessionData, ensureSplitDataForUser } from '@/services/split-data';
import { pendingRecoveryStore } from '@/stores/pending-recovery-store';

type AuthContextValue = {
  user: AppAuthUser | null;
  initializing: boolean;
  refreshSession: () => Promise<void>;
  signOutApp: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AppAuthUser | null>(null);
  const [initializing, setInitializing] = useState(true);

  const refreshSession = useCallback(async () => {
    const session = await getSession();
    const next = mapUser(session?.user ?? null);
    if (next) {
      setUser(next);
      const profile = { id: next.id, name: next.name, email: next.email, avatar: '👤' };
      ensureSplitDataForUser(profile);
      // Fire-and-forget: don't block splash on network sync.
      // MMKV cache will show stale data while this refreshes in background.
      syncGroupsForSessionUser(profile).catch(() => {});
    } else {
      void stopGroupsBackgroundSync();
      stopExpensesBackgroundSync();
      clearSplitSessionData();
      pendingRecoveryStore.clear();
      setUser(null);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await refreshSession();
      } finally {
        if (mounted) {
          setInitializing(false);
        }
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshSession]);

  useEffect(() => {
    const unsub = subscribeAuth((session) => {
      const next = mapUser(session?.user ?? null);
      if (next) {
        setUser(next);
        const profile = { id: next.id, name: next.name, email: next.email, avatar: '👤' };
        ensureSplitDataForUser(profile);
        void syncGroupsForSessionUser(profile);
        return;
      }
      void stopGroupsBackgroundSync();
      stopExpensesBackgroundSync();
      clearSplitSessionData();
      pendingRecoveryStore.clear();
      setUser(null);
    });
    return unsub;
  }, []);

  const signOutApp = useCallback(async () => {
    void stopGroupsBackgroundSync();
    stopExpensesBackgroundSync();
    try {
      // The local sign-out removes the session before its network request, so
      // waiting is only for the server-side revoke; never wait on it for long.
      await settleWithin(authSignOut(), SIGN_OUT_TIMEOUT_MS);
      await signOutGoogleBestEffort();
    } catch {
      // Signing out of this device must not fail on a network error.
    } finally {
      // Clear the data and the user together, after the session is gone, so the
      // app never shows a signed-in shell with its data wiped.
      clearSplitSessionData();
      pendingRecoveryStore.clear();
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({
      user,
      initializing,
      refreshSession,
      signOutApp,
    }),
    [user, initializing, refreshSession, signOutApp],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
