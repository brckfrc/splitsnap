import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

import { buildEmptySplitStateForUser } from '@/data/mock-split-seed';
import { zustandMMKVStorage } from '@/lib/storage';
import type { Expense, ExpenseShare, ExpensePayer, Group, GroupMember, Settlement, User } from '@/types';

type SplitState = {
  users: User[];
  groups: Group[];
  groupMembers: GroupMember[];
  expenses: Expense[];
  expenseShares: ExpenseShare[];
  expensePayers: ExpensePayer[];
  settlements: Settlement[];
  sessionUserId: string | null;
  /** True once MMKV rehydration is complete. */
  _hydrated: boolean;
  /**
   * True once this user's groups and expenses have been loaded in full. Until
   * then an empty list means "not known yet", not "no groups". Persisted, so a
   * later launch shows its cache straight away.
   */
  initialSyncDone: boolean;
  /** The last full load failed. Only matters while `initialSyncDone` is false. */
  syncFailed: boolean;
  setSyncResult: (forUserId: string | null, result: 'started' | 'done' | 'failed') => void;
  resetForUser: (user: User) => void;
  clearSessionData: () => void;
  replaceGroupsAndMembers: (groups: Group[], groupMembers: GroupMember[]) => void;
  replaceExpensesAndSharesForGroup: (
    groupId: string,
    expenses: Expense[],
    expenseShares: ExpenseShare[],
    expensePayers: ExpensePayer[],
    settlements: Settlement[],
  ) => void;
  replaceAllExpensesAndShares: (
    expenses: Expense[],
    expenseShares: ExpenseShare[],
    expensePayers: ExpensePayer[],
    settlements: Settlement[],
  ) => void;
  listGroupsForUser: (userId: string) => Group[];
  getGroup: (groupId: string) => Group | undefined;
  getMembers: (groupId: string) => GroupMember[];
  getExpenses: (groupId: string) => Expense[];
  getShares: (expenseId: string) => ExpenseShare[];
  getPayers: (expenseId: string) => ExpensePayer[];
  getSettlements: (groupId: string) => Settlement[];
};

/**
 * Promise that resolves once the store has been rehydrated from MMKV.
 * Used by the splash gate to avoid showing a blank screen.
 */
let _resolveHydration: () => void;
export const storeHydrated = new Promise<void>((resolve) => {
  _resolveHydration = resolve;
});

export const useSplitDataStore = create<SplitState>()(persist((set, get) => ({
  users: [],
  groups: [],
  groupMembers: [],
  expenses: [],
  expenseShares: [],
  expensePayers: [],
  settlements: [],
  sessionUserId: null,
  _hydrated: false,
  initialSyncDone: false,
  syncFailed: false,

  setSyncResult: (forUserId, result) => {
    // A load that outlived its session says nothing about the current one.
    if (get().sessionUserId !== forUserId) return;
    if (result === 'done') set({ initialSyncDone: true, syncFailed: false });
    else set({ syncFailed: result === 'failed' });
  },

  resetForUser: (user) => {
    const next = buildEmptySplitStateForUser(user);
    set({
      ...next,
      settlements: [],
      sessionUserId: user.id,
      initialSyncDone: false,
      syncFailed: false,
    });
  },

  clearSessionData: () => {
    set({
      users: [],
      groups: [],
      groupMembers: [],
      expenses: [],
      expenseShares: [],
      expensePayers: [],
      settlements: [],
      sessionUserId: null,
      initialSyncDone: false,
      syncFailed: false,
    });
  },

  replaceGroupsAndMembers: (groups, groupMembers) => {
    const prev = get();
    const userMap = new Map<string, User>();
    for (const u of prev.users) {
      userMap.set(u.id, u);
    }
    for (const m of groupMembers) {
      userMap.set(m.userId, m.user);
    }
    for (const e of prev.expenses) {
      if (e.paidByUser) userMap.set(e.paidBy || '', e.paidByUser);
    }
    for (const sh of prev.expenseShares) {
      if (sh.user) userMap.set(sh.userId, sh.user);
    }
    for (const p of prev.expensePayers) {
      if (p.user) userMap.set(p.userId, p.user);
    }
    if (prev.sessionUserId) {
      const self = prev.users.find((u) => u.id === prev.sessionUserId);
      if (self) userMap.set(self.id, self);
    }
    set({
      groups,
      groupMembers,
      users: Array.from(userMap.values()),
    });
  },

  replaceExpensesAndSharesForGroup: (groupId, expenses, expenseShares, expensePayers, settlements) => {
    const prev = get();
    const userMap = new Map<string, User>();
    for (const u of prev.users) {
      userMap.set(u.id, u);
    }
    for (const m of prev.groupMembers) {
      userMap.set(m.userId, m.user);
    }
    for (const e of expenses) {
      if (e.paidByUser) userMap.set(e.paidBy || '', e.paidByUser);
    }
    for (const sh of prev.expenseShares) {
      if (sh.user) userMap.set(sh.userId, sh.user);
    }
    for (const p of prev.expensePayers) {
      if (p.user) userMap.set(p.userId, p.user);
    }
    for (const s of settlements) {
      if (s.fromUser) userMap.set(s.fromUserId, s.fromUser);
      if (s.toUser) userMap.set(s.toUserId, s.toUser);
    }
    for (const e of prev.expenses) {
      if (e.groupId !== groupId && e.paidByUser) userMap.set(e.paidBy || '', e.paidByUser);
    }
    const otherGroupExpenseIds = new Set(
      prev.expenses.filter((e) => e.groupId !== groupId).map((e) => e.id),
    );
    for (const sh of prev.expenseShares) {
      if (otherGroupExpenseIds.has(sh.expenseId) && sh.user) {
        userMap.set(sh.userId, sh.user);
      }
    }
    for (const p of prev.expensePayers) {
      if (otherGroupExpenseIds.has(p.expenseId) && p.user) {
        userMap.set(p.userId, p.user);
      }
    }
    if (prev.sessionUserId) {
      const self = prev.users.find((u) => u.id === prev.sessionUserId);
      if (self) userMap.set(self.id, self);
    }

    const oldExpenseIds = new Set(prev.expenses.filter((e) => e.groupId === groupId).map((e) => e.id));

    set({
      expenses: [...prev.expenses.filter((e) => e.groupId !== groupId), ...expenses],
      expenseShares: [
        ...prev.expenseShares.filter((sh) => !oldExpenseIds.has(sh.expenseId)),
        ...expenseShares,
      ],
      expensePayers: [
        ...prev.expensePayers.filter((p) => !oldExpenseIds.has(p.expenseId)),
        ...expensePayers,
      ],
      settlements: [...prev.settlements.filter((s) => s.groupId !== groupId), ...settlements],
      users: Array.from(userMap.values()),
    });
  },

  replaceAllExpensesAndShares: (expenses, expenseShares, expensePayers, settlements) => {
    const prev = get();
    const userMap = new Map<string, User>();
    for (const u of prev.users) userMap.set(u.id, u);
    for (const m of prev.groupMembers) userMap.set(m.userId, m.user);
    for (const e of expenses) {
      if (e.paidByUser) userMap.set(e.paidBy || '', e.paidByUser);
    }
    for (const sh of expenseShares) {
      if (sh.user) userMap.set(sh.userId, sh.user);
    }
    for (const p of expensePayers) {
      if (p.user) userMap.set(p.userId, p.user);
    }
    for (const s of settlements) {
      if (s.fromUser) userMap.set(s.fromUserId, s.fromUser);
      if (s.toUser) userMap.set(s.toUserId, s.toUser);
    }
    if (prev.sessionUserId) {
      const self = prev.users.find((u) => u.id === prev.sessionUserId);
      if (self) userMap.set(self.id, self);
    }
    set({
      expenses,
      expenseShares,
      expensePayers,
      settlements,
      users: Array.from(userMap.values()),
    });
  },

  listGroupsForUser: (userId) => {
    const { groups, groupMembers } = get();
    const ids = new Set(
      groupMembers.filter((m) => m.userId === userId && !m.leftAt).map((m) => m.groupId),
    );
    return groups.filter((g) => ids.has(g.id));
  },

  getGroup: (groupId) => get().groups.find((g) => g.id === groupId),

  getMembers: (groupId) => get().groupMembers.filter((m) => m.groupId === groupId),

  getExpenses: (groupId) => get().expenses.filter((e) => e.groupId === groupId),

  getShares: (expenseId) => get().expenseShares.filter((s) => s.expenseId === expenseId),

  getPayers: (expenseId) => get().expensePayers.filter((p) => p.expenseId === expenseId),

  getSettlements: (groupId) => get().settlements.filter((s) => s.groupId === groupId),
}), {
  name: 'splitsnap-split-data',
  storage: createJSONStorage(() => zustandMMKVStorage),
  partialize: (state) => ({
    groups: state.groups,
    groupMembers: state.groupMembers,
    expenses: state.expenses,
    expenseShares: state.expenseShares,
    expensePayers: state.expensePayers,
    settlements: state.settlements,
    sessionUserId: state.sessionUserId,
    initialSyncDone: state.initialSyncDone,
  }),
  merge: (persisted, current) => {
    const saved = (persisted ?? {}) as Partial<SplitState>;
    return {
      ...current,
      ...saved,
      // Caches written before this flag existed belong to a session that had synced.
      initialSyncDone: saved.initialSyncDone ?? saved.sessionUserId != null,
    };
  },
  onRehydrateStorage: () => {
    return () => {
      queueMicrotask(() => {
        useSplitDataStore.setState({ _hydrated: true });
        _resolveHydration();
      });
    };
  },
}));

/**
 * Call before a load starts; the returned check says whether its result still
 * belongs to the person using the app. A load that outlives its session must
 * not write: it would put the signed-out account's data back on the phone, or
 * into the next account's lists.
 */
export function sameSession(): () => boolean {
  const { sessionUserId } = useSplitDataStore.getState();
  return () => sessionUserId !== null && useSplitDataStore.getState().sessionUserId === sessionUserId;
}
