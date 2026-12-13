import { AppState } from 'react-native';

import { supabase } from '@/lib/supabase';
import { loadExpensesForGroup, ownWrites } from '@/services/split-data';

const CHANNEL_PREFIX = 'splitsnap-expenses-sync-';

let channel: ReturnType<typeof supabase.channel> | null = null;
let appStateSub: { remove: () => void } | null = null;
// RN 0.88 types this as `string | null | undefined`: it can be unset before the first native update.
let lastAppState: string | null | undefined = AppState.currentState;
let activeGroupId: string | null = null;
let reloadTimer: ReturnType<typeof setTimeout> | null = null;

type RowPayload = { new?: { id?: string } | null; old?: { id?: string } | null };

/** A change event, unless it is the echo of this device's own write. */
function onRowChange(payload: RowPayload) {
  const id = payload.new?.id ?? payload.old?.id;
  if (ownWrites.has(id)) return;
  scheduleReload();
}

function teardownChannel() {
  if (channel) {
    void supabase.removeChannel(channel);
    channel = null;
  }
}

function scheduleReload() {
  if (reloadTimer) clearTimeout(reloadTimer);
  reloadTimer = setTimeout(() => {
    reloadTimer = null;
    if (activeGroupId) {
      void loadExpensesForGroup(activeGroupId).catch(() => {});
    }
  }, 300);
}

export function stopExpensesBackgroundSync() {
  if (reloadTimer) {
    clearTimeout(reloadTimer);
    reloadTimer = null;
  }
  if (appStateSub) {
    appStateSub.remove();
    appStateSub = null;
  }
  teardownChannel();
  activeGroupId = null;
}

/**
 * Initial fetch for one group, Realtime on `expenses` and `settlements` for that
 * group_id, refetch on AppState active.
 *
 * The first `SUBSCRIBED` does not reload: the direct fetch above already runs,
 * and reloading on both doubled every group open. A later `SUBSCRIBED` (the
 * channel rejoined after a drop) does, since events were missed meanwhile. The
 * cost is a sub-second gap between the direct fetch's read and the first
 * subscription; AppState-active and pull-to-refresh still reload.
 *
 * `expense_shares` / `expense_payers` are deliberately not subscribed: both
 * expense RPCs always touch the parent `expenses` row, so a split change already
 * arrives as an `expenses` event, and `loadExpensesForGroup` refetches shares and
 * payers with it.
 */
export async function syncExpensesForGroup(groupId: string): Promise<void> {
  stopExpensesBackgroundSync();
  activeGroupId = groupId;
  lastAppState = AppState.currentState;

  // Not awaited before subscribing: the channel's join no longer waits behind
  // the fetch's round trips.
  void loadExpensesForGroup(groupId).catch(() => {
    /* keep previous store slice */
  });

  let joined = false;
  channel = supabase
    .channel(`${CHANNEL_PREFIX}${groupId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'expenses',
        filter: `group_id=eq.${groupId}`,
      },
      onRowChange,
    )
    // Without this, a payment recorded by someone else never reaches this device
    // until the app is backgrounded and resumed, so the settlement screen keeps
    // offering a suggestion that was already acted on.
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'settlements',
        filter: `group_id=eq.${groupId}`,
      },
      onRowChange,
    )
    .subscribe((status) => {
      if (status !== 'SUBSCRIBED') return;
      if (joined) scheduleReload();
      joined = true;
    });

  appStateSub = AppState.addEventListener('change', (next) => {
    if (lastAppState?.match(/inactive|background/) && next === 'active') {
      scheduleReload();
    }
    lastAppState = next;
  });
}
