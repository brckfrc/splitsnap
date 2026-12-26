import { useEffect, useRef, useState } from 'react';

import type { GroupMember } from '@/types';
import {
  buildExpense,
  limitManualShare,
  sumEntered,
  type AmountInputs,
  type ExpenseFormValues,
  type ExpensePayload,
  type PayerType,
  type SplitType,
} from '@/utils/expense-form';
import { guessCategoryEmoji } from '@/utils/format';
import { notify } from '@/utils/notify';
import { parseAmount, sanitizeAmountInput } from '@/utils/validation';

/** An existing expense to edit. Everything is optional for a new one. */
export type ExpenseFormInitial = Partial<Omit<ExpenseFormValues, 'icon' | 'selected'>> & {
  icon?: string | null;
  participantIds?: string[];
};

type Options = {
  activeMembers: GroupMember[];
  /** Who paid when nothing is chosen yet. */
  defaultPayerId: string;
  /** Read once, on mount. Without it, payer and participants default as soon as the members are known. */
  initial?: ExpenseFormInitial;
};

/** State, derived totals and validation shared by the add and edit expense screens. */
export function useExpenseForm({ activeMembers, defaultPayerId, initial }: Options) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [amount, setAmount] = useState(initial?.amount ?? '');
  const [date, setDate] = useState(() => initial?.date ?? new Date());
  const [pickedIcon, setPickedIcon] = useState<string | null>(initial?.icon ?? null);
  const [paidBy, setPaidBy] = useState(initial?.paidBy ?? '');
  const [payerType, setPayerType] = useState<PayerType>(initial?.payerType ?? 'single');
  const [payerAmounts, setPayerAmounts] = useState<AmountInputs>(initial?.payerAmounts ?? {});
  const [splitType, setSplitType] = useState<SplitType>(initial?.splitType ?? 'equal');
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initial?.participantIds));
  const [manual, setManual] = useState<AmountInputs>(initial?.manual ?? {});
  const [titleError, setTitleError] = useState<string | null>(null);
  const [amountError, setAmountError] = useState<string | null>(null);

  // A new expense starts with everyone sharing; the member list can load after mount.
  const defaultsApplied = useRef(initial != null);
  useEffect(() => {
    if (defaultsApplied.current || activeMembers.length === 0) return;
    defaultsApplied.current = true;
    setPaidBy((p) => p || defaultPayerId);
    setSelected(new Set(activeMembers.map((m) => m.userId)));
  }, [activeMembers, defaultPayerId]);

  const icon = pickedIcon ?? guessCategoryEmoji(title);
  const parsedAmount = parseAmount(amount);
  const total = parsedAmount > 0 ? parsedAmount : 0;

  return {
    activeMembers,
    title,
    setTitle,
    description,
    setDescription,
    amount,
    setAmount,
    date,
    setDate,
    icon,
    pickedIcon,
    setPickedIcon,
    titleError,
    amountError,

    paidBy,
    setPaidBy,
    payerType,
    setPayerType,
    payerAmounts,
    setPayerAmounts,
    setPayerAmount(userId: string, raw: string) {
      setPayerAmounts((prev) => ({ ...prev, [userId]: sanitizeAmountInput(raw) }));
    },

    splitType,
    setSplitType,
    selected,
    setSelected,
    toggleParticipant(userId: string) {
      setSelected((prev) => {
        const next = new Set(prev);
        if (!next.delete(userId)) next.add(userId);
        return next;
      });
    },
    manual,
    setManualAmount(userId: string, raw: string) {
      const value = limitManualShare(raw, userId, { total, selected, manual });
      setManual((prev) => ({ ...prev, [userId]: value }));
    },

    /** The entered amount, or 0 while it is empty or invalid. */
    total,
    perPerson: splitType === 'equal' && selected.size > 0 ? total / selected.size : 0,
    manualTotal: sumEntered(selected, manual),

    /** Shows what is missing and returns null, or returns what to save. */
    validate(): ExpensePayload | null {
      const result = buildExpense(
        { title, description, amount, date, icon, payerType, paidBy, payerAmounts, splitType, selected, manual },
        activeMembers.map((m) => m.userId),
      );
      setTitleError(result.ok ? null : result.titleError);
      setAmountError(result.ok ? null : result.amountError);
      if (result.ok) return result.payload;
      if (result.alert) notify.error(result.alert.title, result.alert.message);
      return null;
    },
  };
}

export type ExpenseForm = ReturnType<typeof useExpenseForm>;
