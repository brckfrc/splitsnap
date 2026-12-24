import { AppState } from 'react-native';

import { supabase } from '@/lib/supabase';
import { refreshEmojiMap } from '@/services/emoji-map-service';
import { loadExpensesForAllGroups } from '@/services/split-data';
import { useSplitDataStore } from '@/stores/split-data-store';
import type { User } from '@/types';
import { createSingleFlight } from '@/utils/single-flight';

import { loadGroupsFromSupabase } from './groups-supabase';

const CHANNEL = 'splitsnap-groups-sync';

let channel: ReturnType<typeof supabase.channel> | null = null;
let appStateSub: { remove: () => void } | null = null;
// RN 0.88 types this as `string | null | undefined`: it can be unset before the first native update.
let lastAppState: string | null | undefined = AppState.currentState;
let reloadTimer: ReturnType<typeof setTimeout> | null = null;
/**
 * The user the running sync belongs to. `syncGroupsForSessionUser` is called by
 * the startup session check and by every auth event (`INITIAL_SESSION`,
 * `TOKEN_REFRESHED`, `USER_UPDATED`, …); for the same user only the first call
 * may set up the channel and load, or startup fires the full reload several
 * times over (docs/PERF-INVESTIGATION.md, Finding 3).
 */
let syncedUserId: string | null = null;
const singleFlight = createSingleFlight();

async function teardownChannel() {
  if (channel) {
    await supabase.removeChannel(channel);
    channel = null;
  }
  const existing = supabase.getChannels().find(
    (c) => c.topic === `realtime:${CHANNEL}` || c.topic === CHANNEL
  );
  if (existing) {
    await supabase.removeChannel(existing);
  }
}

/**
 * Concurrent callers share one reload; see `createSingleFlight`. Keyed by user,
 * so signing in right after a sign-out never waits on the previous user's load.
 */
export function reloadGroupsAndExpenses(): Promise<void> {
  const userId = useSplitDataStore.getState().sessionUserId;
  return singleFlight(`groups:${userId}`, async () => {
    const { setSyncResult } = useSplitDataStore.getState();
    setSyncResult(userId, 'started');
    try {
      await loadGroupsFromSupabase();
      const groupIds = useSplitDataStore.getState().groups.map((g) => g.id);
      await loadExpensesForAllGroups(groupIds);
    } catch (e) {
      setSyncResult(userId, 'failed');
      throw e;
    }
    setSyncResult(userId, 'done');
    // Refresh dynamic emoji map in background (non-blocking)
    refreshEmojiMap().catch(() => {});
  });
}

function scheduleReload() {
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    void reloadGroupsAndExpenses().catch(() => {});
  }, 300);
}

export async function stopGroupsBackgroundSync() {
  syncedUserId = null;
  await stopTimersAndChannel();
}

async function stopTimersAndChannel() {
  if (reloadTimer) {
    clearTimeout(reloadTimer);
    reloadTimer = null;
  }
  if (appStateSub) {
    appStateSub.remove();
    appStateSub = null;
  }
  await teardownChannel();
}

/**
 * Initial fetch, Realtime on `groups` / `group_members`, refetch on AppState
 * active and on a re-join of the channel (not its first join: the initial
 * fetch covers that). A repeat call for the user already synced is a no-op.
 */
export async function syncGroupsForSessionUser(profile: User): Promise<void> {
  if (syncedUserId === profile.id) return;
  // Claimed before the first await, so a second call arriving meanwhile (the
  // session check and INITIAL_SESSION land together) sees it.
  syncedUserId = profile.id;
  await stopTimersAndChannel();
  if (syncedUserId !== profile.id) return; // signed out or switched meanwhile
  lastAppState = AppState.currentState;

  let joined = false;

  channel = supabase
    .channel(CHANNEL)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'groups' },
      () => scheduleReload(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'group_members' },
      () => scheduleReload(),
    )
    .subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      if (joined) scheduleReload();
      joined = true;
    });

  try {
    await reloadGroupsAndExpenses();
  } catch {
    /* keep previous store data on failure */
  }
  if (syncedUserId !== profile.id) return; // signed out during the load

  appStateSub = AppState.addEventListener('change', (next) => {
    if (lastAppState?.match(/inactive|background/) && next === 'active') {
      scheduleReload();
    }
    lastAppState = next;
  });
}
