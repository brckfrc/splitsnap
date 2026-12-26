/**
 * Split / group / expense data layer. Groups and members sync from Supabase (`groups-sync`);
 * expenses sync from Supabase (`expenses-sync` + `expenses-supabase`).
 */

import {
  createExpenseRemote,
  fetchExpensesForGroupPayload,
  fetchExpensesForGroupsPayload,
  softDeleteExpenseRemote,
  updateExpenseRemote,
} from '@/services/expenses-supabase';
import {
  createSettlementRemote,
  fetchSettlementsForGroup,
  fetchSettlementsForGroups,
  softDeleteSettlementRemote,
} from '@/services/settlements-supabase';
import { sameSession, useSplitDataStore } from '@/stores/split-data-store';
import type { User } from '@/types';
import { settleWithin } from '@/utils/async';
import { createRecentIds } from '@/utils/recent-ids';
import { createSingleFlight } from '@/utils/single-flight';

/** Concurrent reloads of the same data share one fetch (see `createSingleFlight`). */
const singleFlight = createSingleFlight();

/**
 * Ids of `expenses` / `settlements` rows this device wrote in the last few
 * seconds. `expenses-sync` skips their Realtime events: the write already
 * refreshes the group.
 */
export const ownWrites = createRecentIds(5000);

/**
 * How long a save waits for the refreshed list before closing the screen. On a
 * healthy backend the refetch is done well within this, so the list the user
 * returns to already shows the change; when the backend is slow the screen
 * closes anyway and the refetch finishes in the background, instead of keeping
 * the user on a spinner for every sequential round trip.
 */
const SAVE_REFRESH_WAIT_MS = 1500;

async function refreshAfterWrite(groupId: string): Promise<void> {
  const refresh = loadExpensesForGroup(groupId);
  // Past the wait nobody awaits it any more; a later failure must not surface
  // as an unhandled rejection.
  refresh.catch(() => {});
  try {
    await settleWithin(refresh, SAVE_REFRESH_WAIT_MS);
  } catch {
    // The write succeeded; a failed refetch must not turn into a save error
    // (retrying it would book the expense twice). The next reload catches up.
  }
}

/**
 * Splits `amount` evenly across `participantIds`, with the rounding remainder on
 * the first participant.
 *
 * Zero rows are dropped, which matters once `amount / n` falls below a kurus: a
 * 0.02 expense across three people works out to `[0.02, 0, 0]`, and the server's
 * `validate_expense_allocations` rejects any share `<= 0`, so the whole save
 * failed with a raw RPC error. The rows that remain still sum to the total, so
 * the split stays valid — someone simply absorbs an amount too small to divide.
 *
 * Shared by `addExpense` and `updateExpense` so the two cannot drift apart.
 */
function equalShares(
  amount: number,
  participantIds: string[],
): { userId: string; amount: number }[] {
  const n = participantIds.length;
  if (n === 0) return [];
  const totalCents = Math.round(amount * 100);
  const baseCents = Math.floor(totalCents / n);
  const remainderCents = totalCents % n;
  return participantIds
    .map((userId, i) => ({
      userId,
      amount: (baseCents + (i < remainderCents ? 1 : 0)) / 100,
    }))
    .filter((s) => s.amount > 0);
}

export function ensureSplitDataForUser(user: User) {
  const { sessionUserId, resetForUser } = useSplitDataStore.getState();
  if (sessionUserId !== user.id) {
    resetForUser(user);
  }
}

export function clearSplitSessionData() {
  useSplitDataStore.getState().clearSessionData();
}

export function loadExpensesForGroup(groupId: string): Promise<void> {
  return singleFlight(`group:${groupId}`, async () => {
    const stillSignedIn = sameSession();
    const [payload, settlements] = await Promise.all([
      fetchExpensesForGroupPayload(groupId),
      fetchSettlementsForGroup(groupId),
    ]);
    if (!stillSignedIn()) return;
    useSplitDataStore
      .getState()
      .replaceExpensesAndSharesForGroup(
        groupId,
        payload.expenses,
        payload.expenseShares,
        payload.expensePayers,
        settlements,
      );
  });
}

export function loadExpensesForAllGroups(groupIds: string[]): Promise<void> {
  if (groupIds.length === 0) {
    // The last group is gone: so is everything that belonged to it.
    useSplitDataStore.getState().replaceAllExpensesAndShares([], [], [], []);
    return Promise.resolve();
  }
  const key = `all:${[...groupIds].sort().join(',')}`;
  return singleFlight(key, async () => {
    const stillSignedIn = sameSession();
    const [payload, settlements] = await Promise.all([
      fetchExpensesForGroupsPayload(groupIds),
      fetchSettlementsForGroups(groupIds),
    ]);
    if (!stillSignedIn()) return;
    useSplitDataStore
      .getState()
      .replaceAllExpensesAndShares(
        payload.expenses,
        payload.expenseShares,
        payload.expensePayers,
        settlements,
      );
  });
}

/**
 * After a payment was recorded or taken back. Waits for the full refetch, unlike
 * the expense writes: the settlement screen's suggestions come from this data,
 * and a stale suggestion left on screen invites recording the same payment
 * twice. A failed refetch is reported apart from a failed save for the same reason.
 */
async function refreshPayments(groupId: string): Promise<{ refreshed: boolean }> {
  try {
    await loadExpensesForGroup(groupId);
    return { refreshed: true };
  } catch {
    return { refreshed: false };
  }
}

export const splitData = {
  listGroupsForUser: (userId: string) => useSplitDataStore.getState().listGroupsForUser(userId),
  getGroup: (groupId: string) => useSplitDataStore.getState().getGroup(groupId),
  getMembers: (groupId: string) => useSplitDataStore.getState().getMembers(groupId),
  getExpenses: (groupId: string) => useSplitDataStore.getState().getExpenses(groupId),
  getShares: (expenseId: string) => useSplitDataStore.getState().getShares(expenseId),
  getPayers: (expenseId: string) => useSplitDataStore.getState().getPayers(expenseId),
  getSettlements: (groupId: string) => useSplitDataStore.getState().getSettlements(groupId),

  loadExpensesForGroup,

  addExpense: async (input: {
    groupId: string;
    title: string;
    description?: string;
    amount: number;
    date: string;
    paidBy?: string;
    createdBy: string;
    splitType: 'equal' | 'manual';
    icon?: string | null;
    participantIds: string[];
    manualAmounts?: Record<string, number>;
    payerAmounts?: Record<string, number>;
    receiptStoragePath?: string | null;
    ocrSuggestions?: { merchantName?: string; date?: string; total?: number } | null;
  }) => {
    const {
      groupId,
      title,
      description,
      amount,
      date,
      paidBy,
      createdBy,
      splitType,
      icon,
      participantIds,
      manualAmounts,
      payerAmounts,
      receiptStoragePath,
      ocrSuggestions,
    } = input;

    let shares: { userId: string; amount: number }[] = [];
    if (splitType === 'equal' && participantIds.length > 0) {
      shares = equalShares(amount, participantIds);
    } else if (splitType === 'manual' && manualAmounts) {
      shares = participantIds
        .map((userId) => {
          const shareAmount = manualAmounts[userId] ?? 0;
          return { userId, amount: shareAmount };
        })
        .filter((s) => s.amount > 0);
    }

    let payers: { userId: string; amount: number }[] = [];
    if (payerAmounts && Object.keys(payerAmounts).length > 0) {
      payers = Object.entries(payerAmounts)
        .map(([userId, payerAmount]) => ({ userId, amount: payerAmount }))
        .filter((p) => p.amount > 0);
    } else if (paidBy) {
      payers = [{ userId: paidBy, amount }];
    }
    if (payers.length === 0) {
      payers = [{ userId: paidBy || createdBy, amount }];
    }

    const newId = await createExpenseRemote({
      groupId,
      title,
      description,
      amount,
      expenseDate: date,
      paidBy,
      createdBy,
      splitType,
      icon,
      shares,
      payers,
      receiptStoragePath,
      ocrSuggestions,
    });
    if (newId) ownWrites.add(newId);
    await refreshAfterWrite(groupId);
  },

  updateExpense: async (input: {
    expenseId: string;
    groupId: string;
    title: string;
    description?: string;
    amount: number;
    date: string;
    icon?: string | null;
    splitType: 'equal' | 'manual';
    participantIds: string[];
    manualAmounts?: Record<string, number>;
    payerAmounts?: Record<string, number>;
    receiptStoragePath?: string | null;
    ocrSuggestions?: { merchantName?: string; date?: string; total?: number } | null;
  }) => {
    const exp = useSplitDataStore.getState().expenses.find((e) => e.id === input.expenseId);
    if (!exp) throw new Error('expense_not_found');

    let shares: { userId: string; amount: number }[] = [];
    if (input.splitType === 'equal' && input.participantIds.length > 0) {
      shares = equalShares(input.amount, input.participantIds);
    } else if (input.splitType === 'manual' && input.manualAmounts) {
      shares = input.participantIds
        .map((userId) => {
          const shareAmount = input.manualAmounts![userId] ?? 0;
          return { userId, amount: shareAmount };
        })
        .filter((s) => s.amount > 0);
    }

    let payers: { userId: string; amount: number }[] = [];
    if (input.payerAmounts && Object.keys(input.payerAmounts).length > 0) {
      payers = Object.entries(input.payerAmounts)
        .map(([userId, payerAmount]) => ({ userId, amount: payerAmount }))
        .filter((p) => p.amount > 0);
    } else {
      const oldPayers = useSplitDataStore.getState().getPayers(input.expenseId);
      if (oldPayers.length > 0) {
        const totalOld = oldPayers.reduce((s, p) => s + p.amount, 0);
        if (Math.abs(totalOld - input.amount) > 0.01 && totalOld > 0) {
          payers = oldPayers.map((p) => ({
            userId: p.userId,
            amount: Math.round((p.amount / totalOld) * input.amount * 100) / 100,
          }));
          const newSum = payers.reduce((s, p) => s + p.amount, 0);
          const remainder = Math.round((input.amount - newSum) * 100) / 100;
          if (payers.length > 0) {
            payers[0].amount += remainder;
          }
        } else {
          payers = oldPayers.map((p) => ({ userId: p.userId, amount: p.amount }));
        }
      } else {
        const selfId = useSplitDataStore.getState().sessionUserId || '';
        payers = [{ userId: selfId, amount: input.amount }];
      }
    }

    ownWrites.add(input.expenseId);
    await updateExpenseRemote({
      expenseId: input.expenseId,
      groupId: input.groupId,
      title: input.title,
      description: input.description,
      amount: input.amount,
      expenseDate: input.date,
      splitType: input.splitType,
      icon: input.icon,
      shares,
      payers,
      receiptStoragePath: input.receiptStoragePath,
      ocrSuggestions: input.ocrSuggestions,
    });
    await refreshAfterWrite(input.groupId);
  },

  deleteExpense: async (expenseId: string, groupId: string) => {
    ownWrites.add(expenseId);
    await softDeleteExpenseRemote(expenseId);
    await refreshAfterWrite(groupId);
  },

  addSettlement: async (input: {
    groupId: string;
    fromUserId: string;
    toUserId: string;
    amount: number;
    note?: string;
  }): Promise<{ refreshed: boolean }> => {
    const id = await createSettlementRemote(input);
    if (typeof id === 'string') ownWrites.add(id);
    return refreshPayments(input.groupId);
  },

  deleteSettlement: async (settlementId: string, groupId: string): Promise<{ refreshed: boolean }> => {
    ownWrites.add(settlementId);
    await softDeleteSettlementRemote(settlementId);
    return refreshPayments(groupId);
  },
};

export { useSplitDataStore };
