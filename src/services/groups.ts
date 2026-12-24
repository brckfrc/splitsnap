/**
 * Group operations for UI. Persisted via Supabase (`groups-supabase`).
 */

import { createGroupRemote, joinGroupByInviteCodeRemote, loadGroupsFromSupabase } from '@/services/groups-supabase';
import type { Group } from '@/types';

/**
 * The write is done at this point: a failed refetch must not be reported as a
 * failed save, or the user creates the same group twice. The Realtime event or
 * the next refresh brings the list up to date.
 */
async function refreshAfterWrite(): Promise<void> {
  try {
    await loadGroupsFromSupabase();
  } catch {
    /* the store keeps the previous list */
  }
}

export const groupsService = {
  async create(input: { name: string; description?: string; ownerId: string }): Promise<Group> {
    const group = await createGroupRemote(input);
    await refreshAfterWrite();
    return group;
  },

  async joinByInviteCode(inviteCode: string): Promise<void> {
    await joinGroupByInviteCodeRemote(inviteCode);
    await refreshAfterWrite();
  },

  async refresh(): Promise<void> {
    await loadGroupsFromSupabase();
  },
};
