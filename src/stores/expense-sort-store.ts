/**
 * The group expense list's sort order, remembered per device (one choice for
 * every group). Defaults to "entered" (newest added first): sorted by the
 * receipt date, an old receipt typed in today landed mid-list and looked
 * missing (developer request, 2026-11-23).
 */

import { mmkv } from '@/lib/storage';
import type { ExpenseSortKey } from '@/utils/expense';

const KEY = 'groupExpenseSortKey';

export const DEFAULT_EXPENSE_SORT_KEY: ExpenseSortKey = 'entered';

export const expenseSortStore = {
  get(): ExpenseSortKey {
    const stored = mmkv.getString(KEY);
    return stored === 'spent' || stored === 'entered' ? stored : DEFAULT_EXPENSE_SORT_KEY;
  },
  set(key: ExpenseSortKey): void {
    mmkv.set(KEY, key);
  },
};
