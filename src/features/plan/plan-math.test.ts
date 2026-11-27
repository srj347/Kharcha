import { IncomeRepeat, OccurrenceStatus, RecurringKind, type Income, type RecurringPayment } from '@/db/types';

import {
  coveredSpend,
  DueState,
  dueDates,
  dueItem,
  freeToSpend,
  incomeItems,
  indexOccurrences,
  lastDueDate,
  nextDueDate,
  outstandingPrincipal,
  paymentsDueBy,
  perDay,
  periodContaining,
  periodsFrom,
  replanReserve,
  reserveFor,
  reserveMonthsLeft,
  reservedThrough,
  salaryDayOf,
  usualSpend,
} from './plan-math';

const L = 100; // paise per rupee

function recurring(overrides: Partial<RecurringPayment> = {}): RecurringPayment {
  return {
    id: 'r1',
    name: 'Home Loan EMI',
    kind: RecurringKind.Loan,
    icon: 'house',
    tint: 'blue',
    amountPaise: 42_000 * L,
    amountVaries: false,
    everyMonths: 1,
    firstDue: '2026-01-05',
    paymentsCount: null,
    categoryId: 'c1',
    paymentMethodId: null,
    autoLog: true,
    remindDays: 2,
    provider: '',
    accountLast4: null,
    principalPaise: null,
    rateBp: null,
    supportPhone: '',
    supportEmail: '',
    note: '',
    trackedFrom: '2026-01-01',
    createdAt: 0,
    ...overrides,
  };
}

describe('plan months', () => {
  it('runs from salary day to the day before the next one', () => {
    expect(periodContaining('2026-11-27', 28)).toEqual({ start: '2026-10-28', end: '2026-11-28' });
    expect(periodContaining('2026-11-28', 28)).toEqual({ start: '2026-11-28', end: '2026-12-28' });
  });

  it('moves salary day 31 to the last day of short months', () => {
    expect(periodContaining('2026-02-15', 31)).toEqual({ start: '2026-01-31', end: '2026-02-28' });
    expect(periodContaining('2026-03-01', 31)).toEqual({ start: '2026-02-28', end: '2026-03-31' });
    expect(periodContaining('2026-04-30', 31)).toEqual({ start: '2026-04-30', end: '2026-05-31' });
  });

  it('uses the calendar month without a salary day', () => {
    expect(periodContaining('2026-11-27', null)).toEqual({ start: '2026-11-01', end: '2026-12-01' });
  });

  it('lists consecutive periods with no gap', () => {
    const periods = periodsFrom(periodContaining('2026-11-28', 31), 4, 31);
    periods.slice(1).forEach((period, index) => expect(period.start).toBe(periods[index].end));
    expect(periods.map((period) => period.start)).toEqual(['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31']);
  });

  it('takes the salary day from the salary income only', () => {
    const base: Income = { id: 'i', name: 'Rent in', amountPaise: 1, repeat: IncomeRepeat.Monthly, day: 10, onDate: null, isSalary: false, createdAt: 0 };
    expect(salaryDayOf([base])).toBeNull();
    expect(salaryDayOf([base, { ...base, id: 's', day: 28, isSalary: true }])).toBe(28);
  });
});

describe('due dates', () => {
  it('keeps the day of the month and clamps short months', () => {
    expect(dueDates(recurring({ firstDue: '2026-01-31' }), '2026-01-01', '2026-05-01')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  });

  it('steps every 3 months and stops after the tenure', () => {
    const quarterly = recurring({ firstDue: '2026-02-10', everyMonths: 3, paymentsCount: 3 });
    expect(dueDates(quarterly, '2026-01-01', '2028-01-01')).toEqual(['2026-02-10', '2026-05-10', '2026-08-10']);
    expect(lastDueDate(quarterly)).toBe('2026-08-10');
  });

  it('finds dates far after the first payment', () => {
    expect(dueDates(recurring({ firstDue: '2015-06-05' }), '2026-11-28', '2026-12-28')).toEqual(['2026-12-05']);
    expect(nextDueDate(recurring({ everyMonths: 12, firstDue: '2020-03-15' }), '2026-11-28')).toBe('2027-03-15');
  });

  it('counts payments due by a day', () => {
    const loan = recurring({ firstDue: '2026-01-05', paymentsCount: 12 });
    expect(paymentsDueBy(loan, '2026-01-04')).toBe(0);
    expect(paymentsDueBy(loan, '2026-01-05')).toBe(1);
    expect(paymentsDueBy(loan, '2026-11-04')).toBe(10);
    expect(paymentsDueBy(loan, '2026-11-05')).toBe(11);
    expect(paymentsDueBy(loan, '2030-01-01')).toBe(12);
  });
});

describe('due item state', () => {
  const today = '2026-12-05';

  it('is upcoming before the date and due on it', () => {
    expect(dueItem(recurring(), '2026-12-06', new Map(), today).state).toBe(DueState.Upcoming);
    expect(dueItem(recurring(), '2026-12-05', new Map(), today).state).toBe(DueState.Due);
  });

  it('is assumed paid for a plan-only payment once the date passed', () => {
    expect(dueItem(recurring({ autoLog: false }), '2026-12-05', new Map(), today).state).toBe(DueState.Assumed);
  });

  it('follows the saved occurrence and its amount', () => {
    const occurrences = indexOccurrences([
      { recurringId: 'r1', dueOn: '2026-11-05', status: OccurrenceStatus.Paid, transactionId: 't1', amountPaise: 41_500 * L },
      { recurringId: 'r1', dueOn: '2026-10-05', status: OccurrenceStatus.Skipped, transactionId: null, amountPaise: null },
      { recurringId: 'r1', dueOn: '2026-09-05', status: OccurrenceStatus.Manual, transactionId: null, amountPaise: null },
    ]);
    expect(dueItem(recurring(), '2026-11-05', occurrences, today)).toMatchObject({ state: DueState.Paid, amountPaise: 41_500 * L, transactionId: 't1' });
    expect(dueItem(recurring(), '2026-10-05', occurrences, today).state).toBe(DueState.Skipped);
    expect(dueItem(recurring({ autoLog: false }), '2026-09-05', occurrences, today).state).toBe(DueState.Due);
  });
});

describe('income', () => {
  it('counts a monthly income once per plan month and a one-time income on its date', () => {
    const salary: Income = { id: 's', name: 'Salary', amountPaise: 1, repeat: IncomeRepeat.Monthly, day: 28, onDate: null, isSalary: true, createdAt: 0 };
    const bonus: Income = { ...salary, id: 'b', name: 'Bonus', repeat: IncomeRepeat.Once, day: null, onDate: '2026-12-15', isSalary: false };
    const period = periodContaining('2026-12-01', 28);
    expect(incomeItems([salary, bonus], period.start, period.end).map((item) => `${item.income.name} ${item.onDate}`)).toEqual([
      'Salary 2026-11-28',
      'Bonus 2026-12-15',
    ]);
  });
});

describe('setting money aside', () => {
  const salaryDay = 28;
  const trip = { amountPaise: 60_000 * L, dueOn: '2027-03-10', reserveFrom: '2026-11-28', reservedBeforePaise: 0, doneOn: null };
  const periods = periodsFrom(periodContaining('2026-11-28', salaryDay), 6, salaryDay);

  it('spreads the amount over the plan months up to the date', () => {
    expect(periods.map((period) => reserveFor(trip, period, salaryDay))).toEqual([15_000 * L, 15_000 * L, 15_000 * L, 15_000 * L, 0, 0]);
    expect(reserveMonthsLeft(trip, periods[1], salaryDay)).toBe(3);
  });

  it('adds up to the full amount, with the rest in the last part', () => {
    const odd = { ...trip, amountPaise: 10_000 * L + 1 };
    const parts = periods.map((period) => reserveFor(odd, period, salaryDay));
    expect(parts.reduce((sum, part) => sum + part, 0)).toBe(odd.amountPaise);
    expect(parts[0]).toBe(2_500 * L);
    expect(reservedThrough(odd, periods[5], salaryDay)).toBe(odd.amountPaise);
  });

  it('sets aside nothing before the plan starts or after it is done', () => {
    expect(reserveFor(trip, periodContaining('2026-10-01', salaryDay), salaryDay)).toBe(0);
    const done = { ...trip, doneOn: '2026-12-30' };
    expect(periods.map((period) => reserveFor(done, period, salaryDay))).toEqual([15_000 * L, 15_000 * L, 0, 0, 0, 0]);
    expect(reservedThrough(done, periods[5], salaryDay)).toBe(30_000 * L);
  });

  it('keeps what was set aside and spreads the rest after an edit', () => {
    // In the third month the user raises the trip to ₹80,000.
    const replanned = { ...trip, amountPaise: 80_000 * L, ...replanReserve(trip, periods[2], salaryDay) };
    expect(replanned).toMatchObject({ reserveFrom: periods[2].start, reservedBeforePaise: 30_000 * L });
    expect(periods.map((period) => reserveFor(replanned, period, salaryDay))).toEqual([0, 0, 25_000 * L, 25_000 * L, 0, 0]);
    expect(reservedThrough(replanned, periods[3], salaryDay)).toBe(80_000 * L);
  });

  it('puts the whole amount in the current month when the date is in it', () => {
    const soon = { ...trip, dueOn: '2026-12-10' };
    expect(reserveFor(soon, periods[0], salaryDay)).toBe(60_000 * L);
  });

  it('covers linked spends only up to the amount', () => {
    expect(coveredSpend(60_000 * L, 0, 20_000 * L)).toBe(20_000 * L);
    expect(coveredSpend(60_000 * L, 50_000 * L, 20_000 * L)).toBe(10_000 * L);
    expect(coveredSpend(60_000 * L, 70_000 * L, 5_000 * L)).toBe(0);
  });

  // Across a whole saving plan, the trip costs the plan exactly its amount
  // once, whether its spends are in the last month or spread over months.
  it('counts the trip once over its whole life', () => {
    const spends = [0, 20_000 * L, 0, 40_000 * L];
    let linkedBefore = 0;
    const totalCost = periods.slice(0, 4).reduce((sum, period, index) => {
      const covered = coveredSpend(trip.amountPaise, linkedBefore, spends[index]);
      linkedBefore += spends[index];
      return sum + reserveFor(trip, period, salaryDay) + spends[index] - covered;
    }, 0);
    expect(totalCost).toBe(trip.amountPaise);
  });
});

describe('summary', () => {
  it('subtracts every commitment from income', () => {
    expect(freeToSpend({ incomePaise: 120_000 * L, recurringPaise: 62_000 * L, reservePaise: 15_000 * L, spentPaise: 24_550 * L, cardGapPaise: 0 })).toBe(18_450 * L);
  });

  it('gives a whole-rupee daily amount and nothing when over', () => {
    expect(perDay(18_450 * L, 30)).toBe(615 * L);
    expect(perDay(-500 * L, 30)).toBe(0);
  });

  it('averages only months with spends', () => {
    expect(usualSpend([0, 30_000 * L, 20_000 * L])).toBe(25_000 * L);
    expect(usualSpend([0, 0])).toBeNull();
  });
});

describe('loans', () => {
  it('reduces the balance to zero over the tenure', () => {
    // ₹50,00,000 at 8.5% for 20 years: EMI ₹43,391.
    const principal = 50_00_000 * L;
    const emi = 43_391 * L;
    expect(outstandingPrincipal(principal, 850, emi, 0)).toBe(principal);
    const afterYear = outstandingPrincipal(principal, 850, emi, 12) ?? 0;
    expect(afterYear).toBeLessThan(principal);
    expect(afterYear).toBeGreaterThan(48_00_000 * L);
    // The EMI is rounded to whole rupees, so a few rupees stay at the end.
    expect(outstandingPrincipal(principal, 850, emi, 240)).toBeLessThan(500 * L);
    expect(outstandingPrincipal(null, 850, emi, 12)).toBeNull();
  });
});
