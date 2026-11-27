/**
 * @jest-environment node
 */
import { createActivity } from '@/db/activities.repo';
import { listCategories } from '@/db/categories.repo';
import { migrate, SCHEMA_VERSION } from '@/db/migrations';
import { createPaymentMethod, setDefaultPaymentMethodId } from '@/db/payment-methods.repo';
import {
  createFutureExpense,
  createRecurring,
  deleteRecurring,
  listOccurrences,
  saveIncome,
  setCardBillAmount,
  updateRecurring,
  type RecurringInput,
} from '@/db/plan.repo';
import { openMemoryDatabase } from '@/db/testing/memory-db';
import { addTransaction, getTransaction, listTransactions } from '@/db/transactions.repo';
import { IncomeRepeat, OccurrenceStatus, PaymentKind, RecurringKind, SplitMode, TransactionSource } from '@/db/types';
import type { ExtractFn } from '@/features/extract/extraction.types';
import { processBankMessages } from '@/features/bank-sms/process-bank-messages';
import { Feature, setFeatureOn } from '@/features/flags/feature-flags';

import { DueState } from './plan-math';
import { cardBillsDue, loadPlanOverview, TimelineKind } from './plan.service';
import { catchUpRecurring, deleteExpenseAndUnpay, markPaid, resetDue, skipDue, undoLogged } from './recurring-payments';

// Jest has no native SettingsManager (UserDefaults).
jest.mock('react-native/Libraries/Settings/Settings', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), watchKeys: jest.fn(), clearWatch: jest.fn() },
}));

const L = 100;

// Local (IST, see the test script) times.
function at(day: string, hour = 10): number {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date, hour).getTime();
}

function categoryId(name: string): string {
  const found = listCategories().find((category) => category.name === name);
  if (!found) throw new Error(`No category ${name}`);
  return found.id;
}

function emi(overrides: Partial<RecurringInput> = {}): RecurringInput {
  return {
    name: 'Home Loan EMI',
    kind: RecurringKind.Loan,
    icon: 'house',
    tint: 'blue',
    amountPaise: 42_000 * L,
    amountVaries: false,
    everyMonths: 1,
    firstDue: '2026-01-05',
    paymentsCount: 240,
    categoryId: categoryId('Bills'),
    paymentMethodId: null,
    autoLog: true,
    remindDays: 2,
    provider: 'HDFC',
    accountLast4: '7781',
    principalPaise: 50_00_000 * L,
    rateBp: 850,
    supportPhone: '1800 202 6161',
    supportEmail: '',
    note: '',
    ...overrides,
  };
}

function spend(amountRupees: number, day: string, extra: Partial<Parameters<typeof addTransaction>[0]> = {}) {
  return addTransaction({ amountPaise: amountRupees * L, categoryId: categoryId('Food'), note: 'x', source: TransactionSource.Manual, occurredAt: at(day), ...extra });
}

beforeEach(() => {
  openMemoryDatabase();
  setFeatureOn(Feature.Plan, true);
});

describe('migration', () => {
  it('keeps split shares when the plan tables are added', () => {
    const adapter = openMemoryDatabase(SCHEMA_VERSION - 2);
    adapter.run("INSERT INTO people (id, name, created_at) VALUES ('p1', 'Asha', 0)");
    // Raw SQL: the repository code expects the latest schema.
    adapter.run(
      `INSERT INTO transactions (id, amount_paise, category_id, note, source, occurred_at, created_at, updated_at, my_share_paise, split_mode)
       VALUES ('t1', ?, ?, 'Dinner', 'manual', 1, 1, 1, ?, ?)`,
      [1200 * L, categoryId('Food'), 400 * L, SplitMode.Equal],
    );
    adapter.run("INSERT INTO split_shares (transaction_id, person_id, share_paise, position) VALUES ('t1', 'p1', ?, 0)", [800 * L]);
    migrate(adapter);
    expect(adapter.get<{ count: number }>('SELECT COUNT(*) AS count FROM split_shares')?.count).toBe(1);
    expect(getTransaction('t1')?.mySharePaise).toBe(400 * L);
  });
});

describe('auto-log', () => {
  it('logs each due date once, from the day the payment was saved', () => {
    const id = createRecurring(emi(), '2026-11-01');
    const logged = catchUpRecurring(at('2026-12-06'));
    expect(logged.map((payment) => payment.dueOn)).toEqual(['2026-11-05', '2026-12-05']);
    expect(logged[1].transaction).toMatchObject({ amountPaise: 42_000 * L, note: 'Home Loan EMI', categoryName: 'Bills' });
    expect(new Date(logged[1].transaction.occurredAt).getHours()).toBe(9);
    expect(catchUpRecurring(at('2026-12-07'))).toEqual([]);
    expect(listOccurrences('2026-01-01', '2027-01-01', id).map((occurrence) => occurrence.status)).toEqual([OccurrenceStatus.Paid, OccurrenceStatus.Paid]);
  });

  it('does not log plan-only or changing amounts', () => {
    createRecurring(emi({ autoLog: false }), '2026-11-01');
    createRecurring(emi({ name: 'Electricity', amountVaries: true }), '2026-11-01');
    expect(catchUpRecurring(at('2026-12-06'))).toEqual([]);
  });

  it('waits for a tap after Undo instead of logging again', () => {
    createRecurring(emi(), '2026-12-01');
    const logged = catchUpRecurring(at('2026-12-05'));
    undoLogged(logged);
    expect(listTransactions({ limit: 10 })).toHaveLength(0);
    expect(catchUpRecurring(at('2026-12-06'))).toEqual([]);
    const overview = loadPlanOverview(at('2026-12-06'));
    expect(overview.due.find((item) => item.dueOn === '2026-12-05')?.state).toBe(DueState.Due);
  });

  it('marks paid, skips and resets a due date', () => {
    const id = createRecurring(emi({ amountVaries: true }), '2026-12-01');
    const paid = markPaid(id, '2026-12-05', 40_100 * L, at('2026-12-06'));
    expect(paid?.amountPaise).toBe(40_100 * L);
    resetDue(id, '2026-12-05', paid?.id ?? null);
    expect(listTransactions({ limit: 10 })).toHaveLength(0);
    skipDue(id, '2026-12-05');
    expect(loadPlanOverview(at('2026-12-06')).totals.recurringPaise).toBe(0);
  });

  it('keeps logged expenses when the payment is deleted', () => {
    const id = createRecurring(emi(), '2026-12-01');
    catchUpRecurring(at('2026-12-05'));
    deleteRecurring(id);
    expect(listTransactions({ limit: 10 })).toHaveLength(1);
  });
});

describe('payments saved mid-month', () => {
  it('takes an expense already saved for a due date as its payment', () => {
    saveIncome({ name: 'Salary', amountPaise: 1_20_000 * L, repeat: IncomeRepeat.Monthly, day: 1, onDate: null, isSalary: true });
    // A bank SMS saved the EMI on 5 Dec; the user adds the EMI on 6 Dec.
    const sms = spend(42_000, '2026-12-05', { source: TransactionSource.Sms, categoryId: categoryId('Bills') });
    const id = createRecurring(emi(), '2026-12-06');
    expect(catchUpRecurring(at('2026-12-06'))).toEqual([]);
    expect(listOccurrences('2026-12-01', '2027-01-01', id)[0]).toMatchObject({ status: OccurrenceStatus.Paid, transactionId: sms.id });
    const overview = loadPlanOverview(at('2026-12-06'));
    expect(overview.totals).toMatchObject({ recurringPaise: 42_000 * L, spentPaise: 0 });
    expect(overview.due[0].state).toBe(DueState.Paid);
  });

  it('does not take a same-amount expense of another kind as the payment', () => {
    spend(42_000, '2026-12-04', { categoryId: categoryId('Shopping') });
    const id = createRecurring(emi(), '2026-12-01');
    expect(catchUpRecurring(at('2026-12-05'))).toHaveLength(1);
    expect(listOccurrences('2026-12-01', '2027-01-01', id)[0].transactionId).not.toBeNull();
    expect(loadPlanOverview(at('2026-12-05')).totals.spentPaise).toBe(42_000 * L);
  });

  it('counts a date before the payment was saved as paid outside Kharcha', () => {
    saveIncome({ name: 'Salary', amountPaise: 1_20_000 * L, repeat: IncomeRepeat.Monthly, day: 1, onDate: null, isSalary: true });
    const id = createRecurring(emi(), '2026-12-06');
    expect(catchUpRecurring(at('2026-12-06'))).toEqual([]);
    expect(listTransactions({ limit: 10 })).toHaveLength(0);
    expect(listOccurrences('2026-12-01', '2027-01-01', id)[0]).toMatchObject({ status: OccurrenceStatus.Paid, transactionId: null });
    expect(loadPlanOverview(at('2026-12-06')).due[0].state).toBe(DueState.Paid);
  });

  it('does not log a due date again after the schedule changes', () => {
    const id = createRecurring(emi(), '2026-12-01');
    catchUpRecurring(at('2026-12-06'));
    updateRecurring(id, emi({ firstDue: '2026-01-04' }), '2026-12-06');
    expect(catchUpRecurring(at('2026-12-06'))).toEqual([]);
    expect(listTransactions({ limit: 10 })).toHaveLength(1);
  });

  it('keeps an unpaid earlier date in Coming up', () => {
    const id = createRecurring(emi({ amountVaries: true }), '2026-12-01');
    const timeline = loadPlanOverview(at('2026-12-08')).timeline;
    expect(timeline.find((item) => item.kind === TimelineKind.Recurring && item.due.recurring.id === id)?.date).toBe('2026-12-05');
  });
});

describe('bank SMS', () => {
  const SMS = 'Rs.42000.00 debited from A/c XX4321 towards EMI for loan a/c ending 7781';
  const model: ExtractFn = async () => ({ note: 'HDFC EMI', amountRupees: 42_000, amountUnsure: false, category: 'Bills', categoryUnsure: false, isExpense: true });

  it('pays the due date when the SMS comes first, so the auto-log does nothing', async () => {
    const id = createRecurring(emi(), '2026-12-01');
    const summary = await processBankMessages([{ seq: 1, text: SMS, receivedAt: at('2026-12-05', 8) }], model, () => undefined);
    expect(summary.saved).toHaveLength(1);
    expect(summary.saved[0]).toMatchObject({ note: 'Home Loan EMI', source: TransactionSource.Sms });
    expect(catchUpRecurring(at('2026-12-05', 12))).toEqual([]);
    expect(listOccurrences('2026-12-01', '2027-01-01', id)[0]).toMatchObject({ status: OccurrenceStatus.Paid, transactionId: summary.saved[0].id });
  });

  it('drops the SMS when the auto-log came first', async () => {
    createRecurring(emi(), '2026-12-01');
    catchUpRecurring(at('2026-12-05', 7));
    const summary = await processBankMessages([{ seq: 1, text: SMS, receivedAt: at('2026-12-05', 11) }], model, () => undefined);
    expect(summary).toMatchObject({ saved: [], skipped: 1 });
    expect(listTransactions({ limit: 10 })).toHaveLength(1);
  });

  it('ignores a different amount, a far date, another account, or a turned-off plan', async () => {
    const hdfc = createPaymentMethod({ kind: PaymentKind.BankAccount, label: 'HDFC Salary', issuer: 'HDFC', holderName: '', last4: '4321', network: null, expiry: null, ifsc: null, upiId: null, tint: 'blue', statementDay: null, dueDay: null });
    const other = createPaymentMethod({ kind: PaymentKind.BankAccount, label: 'SBI', issuer: 'SBI', holderName: '', last4: '9999', network: null, expiry: null, ifsc: null, upiId: null, tint: 'blue', statementDay: null, dueDay: null });
    createRecurring(emi({ paymentMethodId: other.id }), '2026-12-01');
    let summary = await processBankMessages([{ seq: 1, text: SMS, receivedAt: at('2026-12-05') }], model, () => undefined);
    expect(summary.saved[0]?.note).toBe('HDFC EMI'); // account XX4321 is HDFC, the EMI is from SBI
    expect(summary.saved[0]?.paymentMethodId).toBe(hdfc.id);

    openMemoryDatabase();
    setFeatureOn(Feature.Plan, true);
    createRecurring(emi(), '2026-12-01');
    summary = await processBankMessages([{ seq: 1, text: SMS, receivedAt: at('2026-12-15') }], model, () => undefined);
    expect(summary.saved[0]?.note).toBe('HDFC EMI');

    openMemoryDatabase();
    createRecurring(emi(), '2026-12-01');
    summary = await processBankMessages([{ seq: 1, text: SMS, receivedAt: at('2026-12-05') }], model, () => undefined);
    expect(summary.saved[0]?.note).toBe('HDFC EMI');
  });

  it('matches an SMS with no account digits even when the default is a card', async () => {
    const card = createPaymentMethod({ kind: PaymentKind.CreditCard, label: 'Regalia', issuer: 'HDFC', holderName: '', last4: '1111', network: null, expiry: null, ifsc: null, upiId: null, tint: 'slate', statementDay: null, dueDay: null });
    const bank = createPaymentMethod({ kind: PaymentKind.BankAccount, label: 'SBI', issuer: 'SBI', holderName: '', last4: '9999', network: null, expiry: null, ifsc: null, upiId: null, tint: 'blue', statementDay: null, dueDay: null });
    setDefaultPaymentMethodId(card.id);
    createRecurring(emi({ paymentMethodId: bank.id }), '2026-12-01');
    const summary = await processBankMessages([{ seq: 1, text: 'Your EMI of Rs 42,000 has been paid', receivedAt: at('2026-12-05') }], model, () => undefined);
    expect(summary.saved[0]).toMatchObject({ note: 'Home Loan EMI', paymentMethodId: bank.id });
  });

  it('lets the SMS batch Undo put the due date back', async () => {
    const id = createRecurring(emi(), '2026-12-01');
    const summary = await processBankMessages([{ seq: 1, text: SMS, receivedAt: at('2026-12-05', 8) }], model, () => undefined);
    deleteExpenseAndUnpay(summary.saved[0].id);
    expect(listOccurrences('2026-12-01', '2027-01-01', id)[0]).toMatchObject({ status: OccurrenceStatus.Manual, transactionId: null });
    expect(catchUpRecurring(at('2026-12-05', 12))).toEqual([]);
  });

  it('records a plan-only payment without an expense', async () => {
    const id = createRecurring(emi({ autoLog: false }), '2026-12-01');
    const summary = await processBankMessages([{ seq: 1, text: SMS, receivedAt: at('2026-12-04') }], model, () => undefined);
    expect(summary).toMatchObject({ saved: [], skipped: 1 });
    expect(listOccurrences('2026-12-01', '2027-01-01', id)[0]).toMatchObject({ status: OccurrenceStatus.Paid, amountPaise: 42_000 * L });
  });
});

describe('overview', () => {
  function setUpMonth() {
    saveIncome({ name: 'Salary', amountPaise: 1_20_000 * L, repeat: IncomeRepeat.Monthly, day: 28, onDate: null, isSalary: true });
    createRecurring(emi({ firstDue: '2026-01-05' }), '2026-11-28');
    createRecurring(emi({ name: 'Rent', kind: RecurringKind.Rent, amountPaise: 20_000 * L, firstDue: '2026-01-10', paymentsCount: null }), '2026-11-28');
  }

  it('counts an auto-logged EMI once', () => {
    setUpMonth();
    catchUpRecurring(at('2026-12-06'));
    spend(500, '2026-12-01');
    const overview = loadPlanOverview(at('2026-12-06'));
    expect(overview.period).toEqual({ start: '2026-11-28', end: '2026-12-28' });
    expect(overview.totals).toEqual({ incomePaise: 1_20_000 * L, recurringPaise: 62_000 * L, reservePaise: 0, spentPaise: 500 * L, cardGapPaise: 0 });
    expect(overview.freePaise).toBe(57_500 * L);
    expect(overview.daysLeft).toBe(22);
    expect(overview.perDayPaise).toBe(2_613 * L);
  });

  it('sets money aside for a trip and does not count its spends again', () => {
    setUpMonth();
    const goa = createActivity({ name: 'Goa Trip', icon: 'airplane', tint: 'teal', description: '', budgetPaise: null });
    createFutureExpense(
      { name: 'Goa Trip', icon: 'airplane', tint: 'teal', amountPaise: 60_000 * L, dueOn: '2027-03-10', categoryId: categoryId('Travel'), activityId: goa.id, note: '' },
      { reserveFrom: '2026-11-28', reservedBeforePaise: 0 },
    );
    spend(8_000, '2026-12-02', { activityId: goa.id }); // flights booked early
    const overview = loadPlanOverview(at('2026-12-06'));
    expect(overview.totals.reservePaise).toBe(15_000 * L);
    expect(overview.totals.spentPaise).toBe(0);
    expect(overview.reserves[0]).toMatchObject({ partPaise: 15_000 * L, savedPaise: 15_000 * L, monthsLeft: 4, spentPaise: 8_000 * L });
    expect(overview.forecast.map((month) => month.committedPaise / L)).toEqual([77_000, 77_000, 77_000, 77_000, 62_000, 62_000]);
  });

  it('shows card bills from logged spends and adds only a typed gap', () => {
    setUpMonth();
    const card = createPaymentMethod({ kind: PaymentKind.CreditCard, label: 'Regalia', issuer: 'HDFC', holderName: '', last4: '1111', network: null, expiry: null, ifsc: null, upiId: null, tint: 'slate', statementDay: 20, dueDay: 8 });
    spend(3_000, '2026-11-25', { paymentMethodId: card.id }); // in the 21 Nov – 20 Dec cycle
    spend(1_000, '2026-11-10', { paymentMethodId: card.id }); // previous cycle
    const bills = cardBillsDue('2026-12-01', '2027-02-01');
    expect(bills.map((bill) => `${bill.dueOn} ${bill.loggedPaise / L}`)).toEqual(['2026-12-08 1000', '2027-01-08 3000']);

    setCardBillAmount(card.id, '2026-12-08', 6_000 * L);
    const overview = loadPlanOverview(at('2026-12-06'));
    expect(overview.totals.cardGapPaise).toBe(5_000 * L);
    expect(overview.timeline.some((item) => item.kind === TimelineKind.CardBill && item.bill.amountPaise === 6_000 * L)).toBe(true);
  });

  it('estimates usual spending from earlier plan months', () => {
    setUpMonth();
    spend(30_000, '2026-10-01');
    spend(20_000, '2026-11-01');
    expect(loadPlanOverview(at('2026-12-06')).usualSpendPaise).toBe(25_000 * L);
  });

  it('is empty with nothing saved', () => {
    expect(loadPlanOverview(at('2026-12-06'))).toMatchObject({ isEmpty: true, period: { start: '2026-12-01', end: '2027-01-01' } });
  });
});
