import { strings } from '@/i18n';
import { amountsMatch, parseAmount, sanitizeAmountInput, validateAmount, validateExpenseTitle } from '@/utils/validation';

export type PayerType = 'single' | 'multiple';
export type SplitType = 'equal' | 'manual';

/** Typed amounts per user id, as entered. */
export type AmountInputs = Record<string, string>;

export type ExpenseFormValues = {
  title: string;
  description: string;
  amount: string;
  date: Date;
  icon: string;
  payerType: PayerType;
  paidBy: string;
  payerAmounts: AmountInputs;
  splitType: SplitType;
  selected: ReadonlySet<string>;
  manual: AmountInputs;
};

export type ExpensePayload = {
  title: string;
  description: string;
  amount: number;
  date: string;
  icon: string;
  splitType: SplitType;
  participantIds: string[];
  manualAmounts: Record<string, number> | undefined;
  payerAmounts: Record<string, number>;
};

export type ExpenseFormResult =
  | { ok: true; payload: ExpensePayload }
  | {
      ok: false;
      titleError: string | null;
      amountError: string | null;
      /** Problems that have no field of their own to show under. */
      alert: { title: string; message: string } | null;
    };

/**
 * The calendar day of `date` on this device, as `YYYY-MM-DD`. Not
 * `toISOString()`: that is the UTC day, so an expense added in Turkey between
 * midnight and 03:00 was saved with yesterday's date.
 */
export function toDateString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Reads `YYYY-MM-DD` as that day on this device (`new Date(…)` would read it as UTC midnight). */
export function fromDateString(value: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(value);
}

/** The entered amounts above zero, for the given users. */
function enteredAmounts(ids: Iterable<string>, inputs: AmountInputs): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of ids) {
    const v = parseAmount(inputs[id] ?? '');
    if (v > 0) out[id] = v;
  }
  return out;
}

const sum = (amounts: Record<string, number>) => Object.values(amounts).reduce((a, b) => a + b, 0);

export function sumEntered(ids: Iterable<string>, inputs: AmountInputs): number {
  return sum(enteredAmounts(ids, inputs));
}

/** Selects a payer without an amount yet, or removes them together with their amount. */
export function togglePayer(inputs: AmountInputs, userId: string): AmountInputs {
  const { [userId]: current, ...others } = inputs;
  return current === undefined ? { ...inputs, [userId]: '0' } : others;
}

/** What a member's manual share becomes when `raw` is typed: never more than what the others leave. */
export function limitManualShare(
  raw: string,
  userId: string,
  { total, selected, manual }: { total: number; selected: Iterable<string>; manual: AmountInputs },
): string {
  const text = sanitizeAmountInput(raw);
  const typed = parseAmount(text);
  if (Number.isNaN(typed) || total <= 0) return text;
  const others = sumEntered([...selected].filter((id) => id !== userId), manual);
  const max = Math.max(0, total - others);
  return typed > max ? max.toFixed(2) : text;
}

/** Validates the form and turns it into what the save calls take. */
export function buildExpense(values: ExpenseFormValues, activeMemberIds: string[]): ExpenseFormResult {
  const titleError = validateExpenseTitle(values.title);
  const amountError = validateAmount(values.amount).error;
  const noPayer = values.payerType === 'single' && !values.paidBy;
  if (titleError || amountError || noPayer) {
    return {
      ok: false,
      titleError,
      amountError,
      alert: noPayer ? { title: strings.expense.missingInfo, message: strings.expense.choosePayer } : null,
    };
  }
  const refuse = (title: string, message: string): ExpenseFormResult => ({
    ok: false,
    titleError: null,
    amountError: null,
    alert: { title, message },
  });

  const amount = parseAmount(values.amount);
  const payerAmounts =
    values.payerType === 'single'
      ? { [values.paidBy]: amount }
      : enteredAmounts(activeMemberIds, values.payerAmounts);
  if (!amountsMatch(sum(payerAmounts), amount)) {
    return refuse(strings.expense.paymentMismatch, strings.expense.paymentMismatchText);
  }

  const participantIds = [...values.selected];
  if (participantIds.length === 0) return refuse(strings.expense.participant, strings.expense.chooseParticipant);

  const manualAmounts =
    values.splitType === 'manual' ? enteredAmounts(participantIds, values.manual) : undefined;
  if (manualAmounts && !amountsMatch(sum(manualAmounts), amount)) {
    return refuse(strings.expense.amountMismatch, strings.expense.amountMismatchText);
  }

  return {
    ok: true,
    payload: {
      title: values.title,
      description: values.description,
      amount,
      date: toDateString(values.date),
      icon: values.icon,
      splitType: values.splitType,
      participantIds,
      manualAmounts,
      payerAmounts,
    },
  };
}
