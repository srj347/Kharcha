/**
 * @jest-environment node
 */
// Runs with TZ=Asia/Kolkata (see the "test" npm script).
import { listCategories } from '@/db/categories.repo';
import { createRecurring } from '@/db/plan.repo';
import { openMemoryDatabase } from '@/db/testing/memory-db';
import { addTransaction, dayTotal, daySpends, type DaySpend } from '@/db/transactions.repo';
import { RecurringKind, TransactionSource } from '@/db/types';
import { catchUpRecurring } from '@/features/plan/recurring-payments';

import { ADD_URL, buildDailySummary, EMPTY_DAY, HISTORY_URL, planSummaries, SUMMARY_DAYS } from './daily-summary';

// Jest has no native SettingsManager (UserDefaults).
jest.mock('react-native/Libraries/Settings/Settings', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), watchKeys: jest.fn(), clearWatch: jest.fn() },
}));

const L = 100;

function at(day: string, hour: number, minute = 0): number {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, hour, minute).getTime();
}

function categoryId(name: string): string {
  const found = listCategories().find((category) => category.name === name);
  if (!found) throw new Error(`No category ${name}`);
  return found.id;
}

function spend(rupees: number, note: string, occurredAt: number, category = 'Food') {
  return addTransaction({ amountPaise: rupees * L, categoryId: categoryId(category), note, source: TransactionSource.Voice, occurredAt });
}

function item(label: string, rupees: number, planned = false): DaySpend {
  return { label, spendPaise: rupees * L, planned };
}

describe('buildDailySummary', () => {
  it('nudges on a day with nothing logged, and opens Add', () => {
    expect(buildDailySummary([])).toEqual(EMPTY_DAY);
    expect(EMPTY_DAY.url).toBe(ADD_URL);
  });

  it('says "1 expense" for one', () => {
    expect(buildDailySummary([item('Swiggy', 640)])).toEqual({
      title: 'Today · ₹640 · 1 expense',
      body: 'Swiggy ₹640. Missed one? Tap to check.',
      url: HISTORY_URL,
    });
  });

  it('lists the three largest and counts the rest', () => {
    const summary = buildDailySummary([item('Swiggy', 640), item('Uber', 400), item('Blinkit', 200), item('Chai', 40)]);
    expect(summary.title).toBe('Today · ₹1,280 · 4 expenses');
    expect(summary.body).toBe('Swiggy ₹640 · Uber ₹400 · Blinkit ₹200 +1 more. Missed one? Tap to check.');
  });

  it('shortens a long note', () => {
    expect(buildDailySummary([item('Dinner with the whole team at Toit', 3200)]).body).toBe('Dinner with the w… ₹3,200. Missed one? Tap to check.');
  });

  it('counts an EMI in the total but lists day-to-day spends', () => {
    const summary = buildDailySummary([item('Home Loan EMI', 42_000, true), item('Swiggy', 640)]);
    expect(summary.title).toBe('Today · ₹42,640 · 2 expenses');
    expect(summary.body).toBe('Swiggy ₹640 +1 more. Missed one? Tap to check.');
  });

  it('lists the EMI when it is the only expense', () => {
    expect(buildDailySummary([item('Home Loan EMI', 42_000, true)]).body).toBe('Home Loan EMI ₹42,000. Missed one? Tap to check.');
  });

  it('skips a split the user paid none of', () => {
    expect(buildDailySummary([item('Swiggy', 640), item('Movie', 0)]).body).toBe('Swiggy ₹640 +1 more. Missed one? Tap to check.');
  });

  it('reads cleanly when the only expense is a split the user paid none of', () => {
    expect(buildDailySummary([item('Movie', 0)])).toEqual({
      title: 'Today · ₹0 · 1 expense',
      body: '+1 more. Missed one? Tap to check.',
      url: HISTORY_URL,
    });
  });
});

describe('planSummaries', () => {
  const today = buildDailySummary([item('Swiggy', 640)]);

  it('schedules today with the summary and the next days with the nudge', () => {
    const plan = planSummaries(at('2026-11-27', 18), 22 * 60, today);
    expect(plan).toHaveLength(SUMMARY_DAYS);
    expect(plan[0]).toEqual({ id: 'daily.2026-11-27', at: at('2026-11-27', 22), ...today });
    expect(plan[1]).toEqual({ id: 'daily.2026-11-28', at: at('2026-11-28', 22), ...EMPTY_DAY });
    expect(plan[SUMMARY_DAYS - 1].id).toBe('daily.2026-12-03');
  });

  it('starts tomorrow when today\'s time has passed', () => {
    const plan = planSummaries(at('2026-11-27', 22, 30), 22 * 60, today);
    expect(plan).toHaveLength(SUMMARY_DAYS - 1);
    expect(plan[0]).toEqual({ id: 'daily.2026-11-28', at: at('2026-11-28', 22), ...EMPTY_DAY });
  });

  it('uses the chosen time', () => {
    expect(planSummaries(at('2026-11-27', 8), 21 * 60 + 30, today)[0].at).toBe(at('2026-11-27', 21, 30));
  });
});

describe('daySpends', () => {
  beforeEach(() => {
    openMemoryDatabase();
  });

  it('keeps to the local day and matches the History total', () => {
    spend(90, 'Late snack', at('2026-11-26', 23, 50));
    spend(640, 'Swiggy', at('2026-11-27', 0, 10));
    spend(40, '', at('2026-11-27', 16), 'Travel');
    spend(30, 'Tomorrow', at('2026-11-28', 0, 5));

    const spends = daySpends('2026-11-27');
    expect(spends).toEqual([item('Swiggy', 640), item('Travel', 40)]);
    expect(spends.reduce((sum, row) => sum + row.spendPaise, 0)).toBe(dayTotal('2026-11-27'));
  });

  it('marks an auto-logged EMI as planned', () => {
    createRecurring(
      {
        name: 'Home Loan EMI',
        kind: RecurringKind.Loan,
        icon: 'house',
        tint: 'blue',
        amountPaise: 42_000 * L,
        amountVaries: false,
        everyMonths: 1,
        firstDue: '2026-11-27',
        paymentsCount: 240,
        categoryId: categoryId('Bills'),
        paymentMethodId: null,
        autoLog: true,
        remindDays: null,
        provider: '',
        accountLast4: '',
        principalPaise: null,
        rateBp: null,
        supportPhone: '',
        supportEmail: '',
        note: '',
      },
      '2026-11-01',
    );
    catchUpRecurring(at('2026-11-27', 9));
    spend(640, 'Swiggy', at('2026-11-27', 13));

    expect(daySpends('2026-11-27')).toEqual([item('Home Loan EMI', 42_000, true), item('Swiggy', 640)]);
  });
});
