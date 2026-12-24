/**
 * Counts the Supabase requests the app's sync paths make, against a fake client.
 *
 * These pin the request budget of startup, opening a group and saving an
 * expense (docs/PERF-INVESTIGATION.md, Finding 3: startup fired ~60 requests in
 * 7 s on 2026-12-09, a save waited for 4 sequential round trips). A change that
 * brings duplicate reloads back fails here.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- each test needs fresh module state (jest.resetModules), so the services are required inside it. */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

type Call = { kind: 'from' | 'rpc'; name: string };
type StatusCb = (status: string) => void;
type ChangeCb = (payload: { new?: { id?: string } | null; old?: { id?: string } | null }) => void;

const mockCalls: Call[] = [];
const mockChannels: { name: string; status?: StatusCb; handlers: { table: string; cb: ChangeCb }[] }[] = [];

const mockRows: Record<string, unknown[]> = {
  groups: ['g1', 'g2', 'g3'].map((id) => ({
    id, name: id, description: null, owner_id: 'u1', created_at: '2026-12-01T00:00:00Z',
    currency: 'TRY', invite_code: 'X', deleted_at: null,
  })),
  group_members: ['g1', 'g2', 'g3'].map((g) => ({
    group_id: g, user_id: 'u1', role: 'admin', joined_at: '2026-12-01T00:00:00Z', left_at: null,
    profiles: { display_name: 'U', avatar_url: null },
  })),
  expenses: ['g1', 'g2', 'g3'].map((g, i) => ({
    id: `e${i}`, group_id: g, title: 't', description: null, amount: 10, expense_date: '2026-12-01',
    paid_by: 'u1', created_by: 'u1', split_type: 'equal', icon: null, receipt_storage_path: null,
    ocr_suggestions: null, created_at: '2026-12-01T00:00:00Z', updated_at: null, deleted_at: null,
  })),
  expense_shares: [{ expense_id: 'e0', user_id: 'u1', amount: 10, profiles: null }],
  expense_payers: [{ expense_id: 'e0', user_id: 'u1', amount: 10, profiles: null }],
  profiles: [{ id: 'u1', display_name: 'U', avatar_url: null }],
  settlements: [],
};

function mockBuilder(table: string) {
  const result = Promise.resolve({ data: mockRows[table] ?? [], error: null, status: 200 });
  const b: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'is', 'in', 'order', 'update', 'insert', 'single', 'limit', 'range']) {
    b[m] = () => b;
  }
  b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => result.then(res, rej);
  return b;
}

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      mockCalls.push({ kind: 'from', name: table });
      return mockBuilder(table);
    },
    rpc: (name: string) => {
      mockCalls.push({ kind: 'rpc', name });
      return Promise.resolve({
        data: name === 'create_expense_with_shares' ? 'e-new' : [],
        error: null,
        status: 200,
      });
    },
    channel: (name: string) => {
      const ch = { name, status: undefined as StatusCb | undefined, handlers: [] as { table: string; cb: ChangeCb }[] };
      mockChannels.push(ch);
      const api = {
        on: (_t: string, filter: { table: string }, cb: ChangeCb) => {
          ch.handlers.push({ table: filter.table, cb });
          return api;
        },
        subscribe: (cb: StatusCb) => {
          ch.status = cb;
          return api;
        },
      };
      return api;
    },
    removeChannel: async () => {},
    getChannels: () => [],
  },
}));

jest.mock('@/lib/storage', () => {
  const mem = new Map<string, string>();
  const mmkv = {
    getString: (k: string) => mem.get(k),
    set: (k: string, v: string) => void mem.set(k, v),
    remove: (k: string) => void mem.delete(k),
  };
  return {
    mmkv,
    zustandMMKVStorage: {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    },
  };
});

const flush = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};

const user = { id: 'u1', name: 'U', email: '', avatar: '👤' };

function requests() {
  return mockCalls.length;
}

describe('sync request budget', () => {
  beforeEach(() => {
    jest.resetModules();
    mockCalls.length = 0;
    mockChannels.length = 0;
  });

  it('startup: the session check plus repeated auth events load once', async () => {
    const { syncGroupsForSessionUser } = require('@/services/groups-sync');
    const { useSplitDataStore } = require('@/stores/split-data-store');
    useSplitDataStore.getState().resetForUser(user);

    // refreshSession, INITIAL_SESSION and TOKEN_REFRESHED, as on a cold start.
    const a = syncGroupsForSessionUser(user);
    const b = syncGroupsForSessionUser(user);
    await Promise.all([a, b]);
    mockChannels.forEach((c) => c.status?.('SUBSCRIBED'));
    await syncGroupsForSessionUser(user);
    await new Promise((r) => setTimeout(r, 400)); // past the 300 ms reload debounce
    await flush();

    // groups, group_members, expenses, settlements, profiles, shares, payers, emoji stats.
    expect(mockCalls.map((c) => c.name).sort()).toEqual(
      [
        'expense_payers', 'expense_shares', 'expenses', 'get_emoji_usage_stats',
        'group_members', 'groups', 'profiles', 'settlements',
      ].sort(),
    );
    expect(mockChannels).toHaveLength(1);
  });

  it('opening a group loads it once, not again on the channel join', async () => {
    const { syncExpensesForGroup, stopExpensesBackgroundSync } = require('@/services/expenses-sync');
    await syncExpensesForGroup('g1');
    mockChannels.forEach((c) => c.status?.('SUBSCRIBED'));
    await new Promise((r) => setTimeout(r, 400));
    await flush();
    stopExpensesBackgroundSync();

    // expenses + settlements together, then profiles, shares, payers.
    expect(requests()).toBe(5);
  });

  it('saving an edit: the RPC, one refresh, and no second refresh for its own Realtime echo', async () => {
    const { syncExpensesForGroup, stopExpensesBackgroundSync } = require('@/services/expenses-sync');
    const { splitData, useSplitDataStore } = require('@/services/split-data');
    useSplitDataStore.getState().resetForUser(user);
    await syncExpensesForGroup('g1');
    mockChannels.forEach((c) => c.status?.('SUBSCRIBED'));
    await flush();
    mockCalls.length = 0;

    await splitData.updateExpense({
      expenseId: 'e0', groupId: 'g1', title: 't', amount: 12, date: '2026-12-01',
      splitType: 'equal', participantIds: ['u1'],
    });
    // The echo of the write arrives over Realtime.
    mockChannels[0].handlers.find((h) => h.table === 'expenses')?.cb({ new: { id: 'e0' } });
    await new Promise((r) => setTimeout(r, 400));
    await flush();
    stopExpensesBackgroundSync();

    expect(mockCalls.filter((c) => c.kind === 'rpc').map((c) => c.name)).toEqual(['update_expense_with_shares']);
    expect(requests()).toBe(6);
  });

  it("another member's change still reloads", async () => {
    const { syncExpensesForGroup, stopExpensesBackgroundSync } = require('@/services/expenses-sync');
    await syncExpensesForGroup('g1');
    mockChannels.forEach((c) => c.status?.('SUBSCRIBED'));
    await flush();
    mockCalls.length = 0;

    mockChannels[0].handlers.find((h) => h.table === 'expenses')?.cb({ new: { id: 'someone-else' } });
    await new Promise((r) => setTimeout(r, 400));
    await flush();
    stopExpensesBackgroundSync();

    expect(requests()).toBe(5);
  });

  it('a re-join after a drop reloads, the first join does not', async () => {
    const { syncExpensesForGroup, stopExpensesBackgroundSync } = require('@/services/expenses-sync');
    await syncExpensesForGroup('g1');
    mockChannels[0].status?.('SUBSCRIBED');
    await new Promise((r) => setTimeout(r, 400));
    await flush();
    const afterFirst = requests();
    mockChannels[0].status?.('CHANNEL_ERROR');
    mockChannels[0].status?.('SUBSCRIBED');
    await new Promise((r) => setTimeout(r, 400));
    await flush();
    stopExpensesBackgroundSync();

    expect(afterFirst).toBe(5);
    expect(requests()).toBe(10);
  });

  it('an empty list only counts as "no groups" after a full load', async () => {
    const { syncGroupsForSessionUser } = require('@/services/groups-sync');
    const { useSplitDataStore } = require('@/stores/split-data-store');
    useSplitDataStore.getState().resetForUser(user);
    expect(useSplitDataStore.getState().initialSyncDone).toBe(false);

    await syncGroupsForSessionUser(user);
    expect(useSplitDataStore.getState()).toMatchObject({ initialSyncDone: true, syncFailed: false });

    useSplitDataStore.getState().clearSessionData();
    expect(useSplitDataStore.getState().initialSyncDone).toBe(false);
  });

  it('a failed first load is reported, and a retry clears it', async () => {
    const { reloadGroupsAndExpenses } = require('@/services/groups-sync');
    const { useSplitDataStore } = require('@/stores/split-data-store');
    const { supabase } = require('@/lib/supabase');
    useSplitDataStore.getState().resetForUser(user);
    const from = supabase.from;
    supabase.from = () => {
      throw new Error('offline');
    };

    await expect(reloadGroupsAndExpenses()).rejects.toThrow('offline');
    expect(useSplitDataStore.getState()).toMatchObject({ initialSyncDone: false, syncFailed: true });

    supabase.from = from;
    await reloadGroupsAndExpenses();
    expect(useSplitDataStore.getState()).toMatchObject({ initialSyncDone: true, syncFailed: false });
  });

  it("a load that outlives its session does not mark the next user's data as loaded", async () => {
    const { reloadGroupsAndExpenses } = require('@/services/groups-sync');
    const { useSplitDataStore } = require('@/stores/split-data-store');
    useSplitDataStore.getState().resetForUser(user);

    const stale = reloadGroupsAndExpenses();
    useSplitDataStore.getState().resetForUser({ ...user, id: 'u2' });
    await stale;

    expect(useSplitDataStore.getState().initialSyncDone).toBe(false);
  });

  it('a cache saved before the flag existed is shown without a skeleton', async () => {
    const { mmkv } = require('@/lib/storage');
    mmkv.set('splitsnap-split-data', JSON.stringify({ state: { groups: [], sessionUserId: 'u1' }, version: 0 }));
    const { useSplitDataStore, storeHydrated } = require('@/stores/split-data-store');
    await storeHydrated;

    expect(useSplitDataStore.getState().initialSyncDone).toBe(true);
  });
});
