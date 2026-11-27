import { RecurringKind, type RecurringPayment } from '@/db/types';

import { buildRecurringShareText, compactINR, ordinal, parseRate, periodLabel, rateLabel, relativeDay, repeatLabel } from './plan-format';

const loan: RecurringPayment = {
  id: 'r1',
  name: 'Home Loan EMI',
  kind: RecurringKind.Loan,
  icon: 'house',
  tint: 'blue',
  amountPaise: 42_000_00,
  amountVaries: false,
  everyMonths: 1,
  firstDue: '2024-01-05',
  paymentsCount: 240,
  categoryId: 'c',
  paymentMethodId: null,
  autoLog: true,
  remindDays: 2,
  provider: 'HDFC Bank',
  accountLast4: '7781',
  principalPaise: 50_00_000_00,
  rateBp: 850,
  supportPhone: '1800 202 6161',
  supportEmail: '',
  note: '',
  trackedFrom: '2026-11-27',
  createdAt: 0,
};

describe('plan text', () => {
  it('names days and schedules', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 31].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '31st']);
    expect(repeatLabel(loan)).toBe('5th of every month');
    expect(repeatLabel({ everyMonths: 3, firstDue: '2026-02-10' })).toBe('every 3 months on the 10th');
    expect(repeatLabel({ everyMonths: 12, firstDue: '2026-03-15' })).toBe('every year on 15 Mar');
  });

  it('shows the last day of a period and relative days', () => {
    expect(periodLabel('2026-11-28', '2026-12-28', '2026-12-01')).toBe('28 Nov – 27 Dec');
    expect(relativeDay('2026-12-01', '2026-12-01')).toBe('Today');
    expect(relativeDay('2026-12-04', '2026-12-01')).toBe('In 3 days');
    expect(relativeDay('2026-11-29', '2026-12-01')).toBe('2 days ago');
  });

  it('writes short amounts and rates', () => {
    expect(compactINR(18_450_00)).toBe('₹18k');
    expect(compactINR(4_500_00)).toBe('₹4.5k');
    expect(compactINR(1_20_000_00)).toBe('₹1.2L');
    expect(compactINR(-2_000_00)).toBe('−₹2k');
    expect(rateLabel(850)).toBe('8.5%');
    expect(rateLabel(900)).toBe('9%');
    expect(parseRate('8.75')).toBe(875);
    expect(parseRate('101')).toBeNull();
  });

  it('shares the full number only when given', () => {
    const locked = buildRecurringShareText(loan, null, 'HDFC ·4321');
    expect(locked).not.toContain('Loan number');
    expect(buildRecurringShareText(loan, '501001237781', null)).toBe(
      [
        'Home Loan EMI',
        'Lender: HDFC Bank',
        'Loan number: 501001237781',
        'EMI: ₹42,000, 5th of every month',
        'Loan amount: ₹50,00,000',
        'Interest rate: 8.5%',
        'Tenure: 240 payments',
        'Customer care: 1800 202 6161',
      ].join('\n'),
    );
  });
});
