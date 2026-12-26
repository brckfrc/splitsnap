import { describe, expect, it } from '@jest/globals';

import {
  buildExpense,
  fromDateString,
  limitManualShare,
  sumEntered,
  togglePayer,
  toDateString,
  type ExpenseFormValues,
} from '@/utils/expense-form';

const members = ['a', 'b', 'c'];

const values = (over: Partial<ExpenseFormValues> = {}): ExpenseFormValues => ({
  title: 'Yemek',
  description: '',
  amount: '300',
  date: new Date(2026, 11, 23, 14, 0),
  icon: '🍔',
  payerType: 'single',
  paidBy: 'a',
  payerAmounts: {},
  splitType: 'equal',
  selected: new Set(members),
  manual: {},
  ...over,
});

function refused(over: Partial<ExpenseFormValues>) {
  const r = buildExpense(values(over), members);
  if (r.ok) throw new Error('expected the form to be refused');
  return r;
}

describe('buildExpense', () => {
  it('one payer, equal split', () => {
    expect(buildExpense(values(), members)).toEqual({
      ok: true,
      payload: {
        title: 'Yemek',
        description: '',
        amount: 300,
        date: '2026-12-23',
        icon: '🍔',
        splitType: 'equal',
        participantIds: members,
        manualAmounts: undefined,
        payerAmounts: { a: 300 },
      },
    });
  });

  it('several payers and manual shares, ignoring empty and zero entries', () => {
    const r = buildExpense(
      values({
        payerType: 'multiple',
        payerAmounts: { a: '200,50', b: '99,50', c: '0' },
        splitType: 'manual',
        selected: new Set(['a', 'b']),
        manual: { a: '100', b: '200', c: '50' },
      }),
      members,
    );
    expect(r).toMatchObject({
      ok: true,
      payload: { payerAmounts: { a: 200.5, b: 99.5 }, participantIds: ['a', 'b'], manualAmounts: { a: 100, b: 200 } },
    });
  });

  it('reports the title and the amount together', () => {
    const r = refused({ title: ' ', amount: 'abc' });
    expect(r.titleError).toBe('Başlık gerekli.');
    expect(r.amountError).toBe('Geçerli bir tutar girin.');
    expect(r.alert).toBeNull();
  });

  it('refuses a missing payer, no participants, and sums that do not match', () => {
    expect(refused({ paidBy: '' }).alert?.title).toBe('Eksik bilgi');
    expect(refused({ selected: new Set() }).alert?.title).toBe('Katılımcı');
    expect(refused({ payerType: 'multiple', payerAmounts: { a: '100' } }).alert?.title).toBe('Ödeme tutarı uyuşmuyor');
    expect(refused({ splitType: 'manual', manual: { a: '100', b: '100' } }).alert?.title).toBe('Tutar uyuşmuyor');
  });

  it('leaves out a payer who is no longer an active member', () => {
    expect(
      refused({ payerType: 'multiple', payerAmounts: { a: '200', gone: '100' } }).alert?.title,
    ).toBe('Ödeme tutarı uyuşmuyor');
  });
});

describe('manual shares', () => {
  const ctx = { total: 300, selected: members, manual: { a: '100', b: '150' } };

  it('caps a share at what the others leave', () => {
    expect(limitManualShare('80', 'c', ctx)).toBe('50.00');
    expect(limitManualShare('40', 'c', ctx)).toBe('40');
    expect(limitManualShare('160', 'b', ctx)).toBe('160');
  });

  it('keeps unfinished input and strips other characters', () => {
    expect(limitManualShare('', 'c', ctx)).toBe('');
    expect(limitManualShare('12,', 'c', ctx)).toBe('12,');
    expect(limitManualShare('₺4x5', 'c', ctx)).toBe('45');
    expect(limitManualShare('999', 'c', { ...ctx, total: 0 })).toBe('999');
  });

  it('sums only the given users', () => {
    expect(sumEntered(['a', 'c'], ctx.manual)).toBe(100);
  });
});

describe('togglePayer', () => {
  it('selects a payer before an amount is typed', () => {
    expect(togglePayer({}, 'a')).toEqual({ a: '0' });
    expect(togglePayer({ a: '100' }, 'b')).toEqual({ a: '100', b: '0' });
  });

  it('removes a selected payer, with or without an amount', () => {
    expect(togglePayer({ a: '100', b: '0' }, 'a')).toEqual({ b: '0' });
    expect(togglePayer({ a: '100', b: '' }, 'b')).toEqual({ a: '100' });
  });
});

describe('expense dates', () => {
  it('uses the day on the device, also right after midnight', () => {
    expect(toDateString(new Date(2026, 11, 23, 0, 30))).toBe('2026-12-23');
    expect(toDateString(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('round-trips a stored date', () => {
    expect(toDateString(fromDateString('2026-12-23'))).toBe('2026-12-23');
    expect(toDateString(fromDateString('2026-12-23T00:00:00Z'))).toBe('2026-12-23');
  });
});
