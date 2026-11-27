import { CardNetwork, PaymentKind, type PaymentMethod } from '@/db/types';

import { billingDates, daysUntil, isBillPaid, relativeDays } from './payment-billing';
import { bankKey, groupByBank, matchesSearch } from './payment-groups';

function day(year: number, month: number, date: number): number {
  return new Date(year, month - 1, date, 15, 30).getTime();
}

function midnight(year: number, month: number, date: number): number {
  return new Date(year, month - 1, date).getTime();
}

describe('billing dates', () => {
  it('finds the due date of the bill made this month', () => {
    // Bill on the 5th, due on the 23rd. On 27 Nov the 5 Nov bill was due 23 Nov,
    // so the next due date is for the 5 Dec bill.
    expect(billingDates(5, 23, day(2026, 11, 27))).toEqual({ nextStatement: midnight(2026, 12, 5), nextDue: midnight(2026, 12, 23) });
    expect(billingDates(5, 23, day(2026, 11, 10))).toEqual({ nextStatement: midnight(2026, 12, 5), nextDue: midnight(2026, 11, 23) });
  });

  it('puts the due date in the next month when its day is lower', () => {
    // Bill on the 25th, due on the 12th of the next month.
    expect(billingDates(25, 12, day(2026, 11, 27))).toEqual({ nextStatement: midnight(2026, 12, 25), nextDue: midnight(2026, 12, 12) });
    expect(billingDates(25, 12, day(2026, 12, 13))).toEqual({ nextStatement: midnight(2026, 12, 25), nextDue: midnight(2027, 1, 12) });
  });

  it('counts the statement and due days themselves as today', () => {
    expect(billingDates(27, 15, day(2026, 11, 27))).toEqual({ nextStatement: midnight(2026, 11, 27), nextDue: midnight(2026, 12, 15) });
    expect(billingDates(5, 27, day(2026, 11, 27))).toEqual({ nextStatement: midnight(2026, 12, 5), nextDue: midnight(2026, 11, 27) });
  });

  it('uses the last day of short months for day 31', () => {
    expect(billingDates(31, 20, day(2026, 2, 10)).nextStatement).toBe(midnight(2026, 2, 28));
    expect(billingDates(10, 31, day(2026, 11, 12)).nextDue).toBe(midnight(2026, 11, 30));
  });

  it('works with only one of the two days', () => {
    expect(billingDates(null, 3, day(2026, 11, 27))).toEqual({ nextStatement: null, nextDue: midnight(2026, 12, 3) });
    expect(billingDates(28, null, day(2026, 11, 27))).toEqual({ nextStatement: midnight(2026, 11, 28), nextDue: null });
    expect(billingDates(null, null, day(2026, 11, 27))).toEqual({ nextStatement: null, nextDue: null });
  });

  it('knows when the current bill is paid, and forgets it for the next bill', () => {
    const { nextDue } = billingDates(25, 2, day(2026, 11, 27));
    expect(isBillPaid('2026-12-02', nextDue)).toBe(true);
    expect(isBillPaid(null, nextDue)).toBe(false);
    // After 2 Dec the next bill is due 2 Jan, so the old mark no longer counts.
    expect(isBillPaid('2026-12-02', billingDates(25, 2, day(2026, 12, 3)).nextDue)).toBe(false);
    expect(isBillPaid('2026-12-02', null)).toBe(false);
  });

  it('counts whole days', () => {
    expect(daysUntil(midnight(2026, 12, 2), day(2026, 11, 27))).toBe(5);
    expect(daysUntil(day(2026, 11, 27), day(2026, 11, 27))).toBe(0);
    expect([0, 1, 5].map(relativeDays)).toEqual(['today', 'tomorrow', 'in 5 days']);
  });
});

function method(overrides: Partial<PaymentMethod>): PaymentMethod {
  return {
    id: overrides.label ?? 'm',
    kind: PaymentKind.CreditCard,
    label: 'Card',
    issuer: '',
    holderName: '',
    last4: null,
    network: CardNetwork.Visa,
    expiry: null,
    ifsc: null,
    upiId: null,
    tint: 'blue',
    statementDay: null,
    dueDay: null,
    billPaidFor: null,
    note: '',
    sortOrder: 0,
    createdAt: 0,
    ...overrides,
  };
}

describe('bank groups', () => {
  it('treats spellings of one bank as one group', () => {
    expect(bankKey(' HDFC  Bank ')).toBe('hdfc');
    expect(bankKey('hdfc')).toBe('hdfc');
    expect(bankKey('Bank of Baroda')).toBe('bank of baroda');
  });

  it('groups all kinds by bank, banks A to Z, other last', () => {
    const groups = groupByBank([
      method({ label: 'Regalia', issuer: 'HDFC' }),
      method({ label: 'Coral', issuer: 'ICICI Bank' }),
      method({ label: 'Savings', issuer: 'HDFC Bank', kind: PaymentKind.BankAccount }),
      method({ label: 'GPay', issuer: 'GPay', kind: PaymentKind.Upi }),
      method({ label: 'HDFC UPI', issuer: 'HDFC Bank', kind: PaymentKind.Upi }),
      method({ label: 'Cash', issuer: '', kind: PaymentKind.Cash }),
      method({ label: 'Mystery', issuer: '' }),
    ]);
    expect(groups.map((group) => [group.title, group.methods.map((item) => item.label)])).toEqual([
      ['HDFC Bank', ['Regalia', 'Savings', 'HDFC UPI']],
      ['ICICI Bank', ['Coral']],
      ['Other', ['GPay', 'Cash', 'Mystery']],
    ]);
  });

  it('searches the name, bank, last 4 digits and UPI ID', () => {
    const card = method({ label: 'Regalia', issuer: 'HDFC Bank', last4: '4321' });
    expect(['regal', 'hdfc', '4321', ''].map((query) => matchesSearch(card, query))).toEqual([true, true, true, true]);
    expect(matchesSearch(card, 'icici')).toBe(false);
    expect(matchesSearch(method({ kind: PaymentKind.Upi, upiId: 'suraj@okaxis' }), 'okaxis')).toBe(true);
  });
});
