import { supabase } from '@/lib/supabase';
import { mapProfileToUser, unwrapProfile, type ProfileRow } from '@/services/profile-mapper';
import { readAll } from '@/services/read-all';
import type { Settlement } from '@/types';
import { parseNumeric } from '@/utils/numeric';

type SettlementRow = {
  id: string;
  group_id: string;
  from_user_id: string;
  to_user_id: string;
  amount: string | number;
  note: string | null;
  created_at: string;
  deleted_at: string | null;
  from_profile: ProfileRow | ProfileRow[] | null;
  to_profile: ProfileRow | ProfileRow[] | null;
};

const SETTLEMENT_SELECT = `
  *,
  from_profile:profiles!settlements_from_user_id_fkey(id, display_name, avatar_url),
  to_profile:profiles!settlements_to_user_id_fkey(id, display_name, avatar_url)
`;

function mapSettlementRow(row: SettlementRow): Settlement {
  return {
    id: row.id,
    groupId: row.group_id,
    fromUserId: row.from_user_id,
    toUserId: row.to_user_id,
    fromUser: mapProfileToUser(row.from_user_id, unwrapProfile(row.from_profile)),
    toUser: mapProfileToUser(row.to_user_id, unwrapProfile(row.to_profile)),
    amount: parseNumeric(row.amount),
    note: row.note ?? undefined,
    createdAt: row.created_at,
    deletedAt: row.deleted_at,
  };
}

export async function fetchSettlementsForGroup(groupId: string): Promise<Settlement[]> {
  return fetchSettlementsForGroups([groupId]);
}

/** One request for any number of groups (it used to be one request per group). */
export async function fetchSettlementsForGroups(groupIds: string[]): Promise<Settlement[]> {
  if (groupIds.length === 0) return [];
  const rows = await readAll<SettlementRow>((from, to) =>
    supabase
      .from('settlements')
      .select(SETTLEMENT_SELECT)
      .in('group_id', groupIds)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .order('id')
      .range(from, to),
  );
  return rows.map(mapSettlementRow);
}

export async function createSettlementRemote(input: {
  groupId: string;
  fromUserId: string;
  toUserId: string;
  amount: number;
  note?: string;
}) {
  const { data, error } = await supabase
    .from('settlements')
    .insert({
      group_id: input.groupId,
      from_user_id: input.fromUserId,
      to_user_id: input.toUserId,
      amount: input.amount,
      note: input.note,
    })
    .select('id')
    .single();

  if (error) {
    console.error('createSettlementRemote error:', error);
    throw error;
  }

  return data.id;
}
