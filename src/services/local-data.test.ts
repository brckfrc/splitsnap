/**
 * What the data cached on the phone (`split-data-store.ts`, MMKV) does at the
 * awkward moments: sign-out during a load, account switch, a damaged cache, a
 * load that fails half-way. Written for the review in `docs/LOCAL-DATA.md`.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- each test needs fresh module state (jest.resetModules), so the modules are required inside it. */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

const mockDisk = new Map<string, string>();
/** Requests wait here until the test answers them. */
let mockPending: { table: string; answer: (rows: unknown[] | Error) => void }[] = [];

jest.mock('@/lib/storage', () => ({
  mmkv: { getString: (k: string) => mockDisk.get(k), set: (k: string, v: string) => mockDisk.set(k, v) },
  zustandMMKVStorage: {
    getItem: (k: string) => mockDisk.get(k) ?? null,
    setItem: (k: string, v: string) => void mockDisk.set(k, v),
    removeItem: (k: string) => void mockDisk.delete(k),
  },
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const result = new Promise((resolve) => {
        mockPending.push({
          table,
          answer: (rows) =>
            resolve(
              rows instanceof Error
                ? { data: null, error: { message: rows.message }, status: 500 }
                : { data: rows, error: null, status: 200 },
            ),
        });
      });
      const b: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'is', 'in', 'order', 'range']) b[m] = () => b;
      b.then = (res: (v: unknown) => unknown, rej: (e: unknown) => unknown) => result.then(res, rej);
      return b;
    },
  },
}));

const STORE_KEY = 'splitsnap-split-data';
const deniz = { id: 'deniz', name: 'Deniz', email: 'd@x', avatar: '' };
const mert = { id: 'mert', name: 'Mert', email: 'm@x', avatar: '' };

const groupRow = (id: string) => ({
  id, name: id, description: null, owner_id: 'deniz', created_at: '2026-12-01T00:00:00Z',
  currency: 'TRY', invite_code: 'X', deleted_at: null,
});
const memberRow = (group: string, user: string) => ({
  group_id: group, user_id: user, role: 'admin', joined_at: '2026-12-01T00:00:00Z', left_at: null, profiles: null,
});
const expenseRow = (id: string, group: string, amount: number) => ({
  id, group_id: group, title: id, description: null, amount, expense_date: '2026-12-01', paid_by: 'deniz',
  created_by: 'deniz', split_type: 'equal', icon: null, receipt_storage_path: null, ocr_suggestions: null,
  created_at: '2026-12-01T00:00:00Z', updated_at: null, deleted_at: null,
});

const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

/** Answers the oldest waiting request for `table`. */
async function answer(table: string, rows: unknown[] | Error) {
  await flush();
  const i = mockPending.findIndex((p) => p.table === table);
  if (i < 0) throw new Error(`no request waiting for ${table}`);
  mockPending.splice(i, 1)[0].answer(rows);
  await flush();
}

function load() {
  const { useSplitDataStore } = require('@/stores/split-data-store') as typeof import('@/stores/split-data-store');
  const data = require('@/services/split-data') as typeof import('@/services/split-data');
  const groups = require('@/services/groups-supabase') as typeof import('@/services/groups-supabase');
  return { store: useSplitDataStore, data, groups };
}

const saved = () => JSON.parse(mockDisk.get(STORE_KEY) ?? '{"state":{}}').state;

beforeEach(() => {
  jest.resetModules();
  mockDisk.clear();
  mockPending = [];
});

describe('sign-out and account switch', () => {
  it('leaves nothing of the account on the phone', async () => {
    const { store, data, groups } = load();
    data.ensureSplitDataForUser(deniz);
    const loading = groups.loadGroupsFromSupabase();
    await answer('groups', [groupRow('g1')]);
    await answer('group_members', [memberRow('g1', 'deniz')]);
    await loading;
    expect(saved().groups).toHaveLength(1);

    data.clearSplitSessionData();
    expect(store.getState().groups).toEqual([]);
    expect(saved()).toMatchObject({ groups: [], groupMembers: [], expenses: [], settlements: [], sessionUserId: null });
  });

  it('starts empty for another account', () => {
    const { store, data } = load();
    data.ensureSplitDataForUser(deniz);
    store.getState().replaceGroupsAndMembers([{ id: 'g1' } as never], []);
    data.ensureSplitDataForUser(mert);
    expect(store.getState()).toMatchObject({ groups: [], expenses: [], sessionUserId: 'mert', initialSyncDone: false });
  });

  it('starts without the previous account’s payments', () => {
    const { store, data } = load();
    data.ensureSplitDataForUser(deniz);
    store.getState().replaceAllExpensesAndShares([], [], [], [{ id: 's1', groupId: 'g1' } as never]);
    data.ensureSplitDataForUser(mert);
    expect(store.getState().settlements).toEqual([]);
  });

  it('ignores a load that finishes after the sign-out', async () => {
    const { store, data, groups } = load();
    data.ensureSplitDataForUser(deniz);
    const loading = groups.loadGroupsFromSupabase();
    await answer('groups', [groupRow('g1')]);
    data.clearSplitSessionData();
    await answer('group_members', [memberRow('g1', 'deniz')]);
    await loading;
    expect(store.getState().groups).toEqual([]);
    expect(saved().groups).toEqual([]);
  });

  it('never shows one account’s expenses to the next one', async () => {
    const { store, data } = load();
    data.ensureSplitDataForUser(deniz);
    const loading = data.loadExpensesForAllGroups(['g1']);
    await answer('settlements', []);
    await answer('expenses', [expenseRow('e1', 'g1', 100)]);
    data.clearSplitSessionData();
    data.ensureSplitDataForUser(mert);
    await answer('profiles', []);
    await answer('expense_shares', []);
    await answer('expense_payers', []);
    await loading;
    expect(store.getState().expenses).toEqual([]);
  });
});

describe('the last group is gone', () => {
  it('drops its expenses and payments too', async () => {
    const { store, data } = load();
    data.ensureSplitDataForUser(deniz);
    store.getState().replaceAllExpensesAndShares(
      [{ id: 'e1', groupId: 'g1' } as never], [], [], [{ id: 's1', groupId: 'g1' } as never],
    );
    await data.loadExpensesForAllGroups([]);
    expect(store.getState()).toMatchObject({ expenses: [], settlements: [] });
  });
});

describe('a load that fails', () => {
  it('keeps the previous group data as a whole', async () => {
    const { store, data } = load();
    data.ensureSplitDataForUser(deniz);
    const first = data.loadExpensesForGroup('g1');
    await answer('settlements', []);
    await answer('expenses', [expenseRow('e1', 'g1', 100)]);
    await answer('profiles', []);
    await answer('expense_shares', [{ expense_id: 'e1', user_id: 'deniz', amount: 100, profiles: null }]);
    await answer('expense_payers', [{ expense_id: 'e1', user_id: 'deniz', amount: 100, profiles: null }]);
    await first;
    const before = store.getState();

    const second = data.loadExpensesForGroup('g1');
    await answer('settlements', []);
    await answer('expenses', [expenseRow('e1', 'g1', 250)]);
    await answer('profiles', []);
    await answer('expense_shares', new Error('boom'));
    await expect(second).rejects.toThrow('boom');
    expect(store.getState().expenses).toBe(before.expenses);
    expect(store.getState().expenseShares).toBe(before.expenseShares);
  });
});

describe('the stored copy', () => {
  it('opens empty instead of crashing when it is damaged', async () => {
    mockDisk.set(STORE_KEY, '{"state":{"groups":[');
    const { store } = load();
    await flush();
    expect(store.getState().groups).toEqual([]);
    expect(store.getState()._hydrated).toBe(true);
  });

  it('keeps the empty lists when an older version did not store a field', async () => {
    mockDisk.set(STORE_KEY, JSON.stringify({ state: { sessionUserId: 'deniz', groups: [], expenses: [] }, version: 0 }));
    const { store } = load();
    await flush();
    expect(store.getState().expensePayers).toEqual([]);
    expect(store.getState().settlements).toEqual([]);
    expect(store.getState().initialSyncDone).toBe(true);
  });
});
