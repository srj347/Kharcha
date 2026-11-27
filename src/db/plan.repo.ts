import { createId } from '@/shared/utils/id';
import { MAX_AMOUNT_PAISE } from '@/shared/utils/money';

import { bumpDataVersion } from './data-version';
import { db } from './sql-adapter';
import { SPEND_EXPR } from './transactions.repo';
import {
  CATEGORY_TINTS,
  IncomeRepeat,
  OccurrenceStatus,
  RecurringKind,
  type CardBillAmount,
  type CategoryTint,
  type FutureExpense,
  type Income,
  type Occurrence,
  type RecurringPayment,
} from './types';

// Income, recurring payments, their due dates, future expenses and typed
// card bill amounts. The rules that use them are in features/plan/plan-math.ts.

export const MAX_PLAN_NAME_LENGTH = 40;

export class PlanInputError extends Error {}

function toTint(value: string): CategoryTint {
  return (CATEGORY_TINTS as readonly string[]).includes(value) ? (value as CategoryTint) : 'slate';
}

function assertAmount(amountPaise: number): void {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0 || amountPaise > MAX_AMOUNT_PAISE) {
    throw new PlanInputError('Enter an amount up to ₹99,99,999.');
  }
}

function cleanName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new PlanInputError('Enter a name.');
  return trimmed.slice(0, MAX_PLAN_NAME_LENGTH);
}

// ── Income ────────────────────────────────────────────────────────────────

interface IncomeRecord {
  id: string;
  name: string;
  amountPaise: number;
  repeat: string;
  day: number | null;
  onDate: string | null;
  isSalary: number;
  createdAt: number;
}

const INCOME_COLUMNS = 'id, name, amount_paise AS amountPaise, repeat, day, on_date AS onDate, is_salary AS isSalary, created_at AS createdAt';

function toIncome(record: IncomeRecord): Income {
  return { ...record, repeat: record.repeat === IncomeRepeat.Once ? IncomeRepeat.Once : IncomeRepeat.Monthly, isSalary: record.isSalary === 1 };
}

export function listIncomes(): Income[] {
  return db().all<IncomeRecord>(`SELECT ${INCOME_COLUMNS} FROM incomes ORDER BY is_salary DESC, amount_paise DESC, created_at`).map(toIncome);
}

export function getIncome(id: string): Income | null {
  const record = db().get<IncomeRecord>(`SELECT ${INCOME_COLUMNS} FROM incomes WHERE id = ?`, [id]);
  return record ? toIncome(record) : null;
}

export type IncomeInput = Omit<Income, 'id' | 'createdAt'>;

function checkIncome(input: IncomeInput): IncomeInput {
  assertAmount(input.amountPaise);
  if (input.repeat === IncomeRepeat.Monthly && (input.day === null || input.day < 1 || input.day > 31)) {
    throw new PlanInputError('Pick the day of the month.');
  }
  if (input.repeat === IncomeRepeat.Once && !input.onDate) throw new PlanInputError('Pick the date.');
  const monthly = input.repeat === IncomeRepeat.Monthly;
  return {
    ...input,
    name: cleanName(input.name),
    day: monthly ? input.day : null,
    onDate: monthly ? null : input.onDate,
    isSalary: monthly && input.isSalary,
  };
}

// Only one income is the salary: it sets the plan month.
export function saveIncome(input: IncomeInput, id?: string): string {
  const clean = checkIncome(input);
  const incomeId = id ?? createId();
  db().transaction(() => {
    if (clean.isSalary) db().run('UPDATE incomes SET is_salary = 0 WHERE id != ?', [incomeId]);
    if (id) {
      db().run('UPDATE incomes SET name = ?, amount_paise = ?, repeat = ?, day = ?, on_date = ?, is_salary = ? WHERE id = ?', [
        clean.name,
        clean.amountPaise,
        clean.repeat,
        clean.day,
        clean.onDate,
        clean.isSalary ? 1 : 0,
        id,
      ]);
    } else {
      db().run('INSERT INTO incomes (id, name, amount_paise, repeat, day, on_date, is_salary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
        incomeId,
        clean.name,
        clean.amountPaise,
        clean.repeat,
        clean.day,
        clean.onDate,
        clean.isSalary ? 1 : 0,
        Date.now(),
      ]);
    }
  });
  bumpDataVersion();
  return incomeId;
}

export function deleteIncome(id: string): void {
  db().run('DELETE FROM incomes WHERE id = ?', [id]);
  bumpDataVersion();
}

// ── Recurring payments ────────────────────────────────────────────────────

interface RecurringRecord extends Omit<RecurringPayment, 'kind' | 'tint' | 'amountVaries' | 'autoLog'> {
  kind: string;
  tint: string;
  amountVaries: number;
  autoLog: number;
}

const RECURRING_COLUMNS = `id, name, kind, icon, tint, amount_paise AS amountPaise, amount_varies AS amountVaries, every_months AS everyMonths,
  first_due AS firstDue, payments_count AS paymentsCount, category_id AS categoryId, payment_method_id AS paymentMethodId,
  auto_log AS autoLog, remind_days AS remindDays, provider, account_last4 AS accountLast4, principal_paise AS principalPaise,
  rate_bp AS rateBp, support_phone AS supportPhone, support_email AS supportEmail, note, tracked_from AS trackedFrom, created_at AS createdAt`;

function toKind(value: string): RecurringKind {
  return (Object.values(RecurringKind) as string[]).includes(value) ? (value as RecurringKind) : RecurringKind.Other;
}

function toRecurring(record: RecurringRecord): RecurringPayment {
  return { ...record, kind: toKind(record.kind), tint: toTint(record.tint), amountVaries: record.amountVaries === 1, autoLog: record.autoLog === 1 };
}

export function listRecurring(): RecurringPayment[] {
  return db().all<RecurringRecord>(`SELECT ${RECURRING_COLUMNS} FROM recurring_payments ORDER BY amount_paise DESC, created_at`).map(toRecurring);
}

export function getRecurring(id: string): RecurringPayment | null {
  const record = db().get<RecurringRecord>(`SELECT ${RECURRING_COLUMNS} FROM recurring_payments WHERE id = ?`, [id]);
  return record ? toRecurring(record) : null;
}

export type RecurringInput = Omit<RecurringPayment, 'id' | 'createdAt' | 'trackedFrom'>;

const EVERY_MONTHS = [1, 3, 6, 12];

function checkRecurring(input: RecurringInput): RecurringInput {
  assertAmount(input.amountPaise);
  if (!EVERY_MONTHS.includes(input.everyMonths)) throw new PlanInputError('Pick how often it repeats.');
  if (input.paymentsCount !== null && (!Number.isInteger(input.paymentsCount) || input.paymentsCount <= 0 || input.paymentsCount > 600)) {
    throw new PlanInputError('Enter the number of payments, up to 600.');
  }
  if (input.principalPaise !== null) assertAmount(input.principalPaise);
  if (input.rateBp !== null && (!Number.isInteger(input.rateBp) || input.rateBp < 0 || input.rateBp > 10_000)) {
    throw new PlanInputError('Enter an interest rate up to 100%.');
  }
  return {
    ...input,
    name: cleanName(input.name),
    provider: input.provider.trim(),
    supportPhone: input.supportPhone.trim(),
    supportEmail: input.supportEmail.trim(),
    note: input.note.trim(),
  };
}

function recurringParams(input: RecurringInput): (string | number | null)[] {
  return [
    input.name,
    input.kind,
    input.icon,
    input.tint,
    input.amountPaise,
    input.amountVaries ? 1 : 0,
    input.everyMonths,
    input.firstDue,
    input.paymentsCount,
    input.categoryId,
    input.paymentMethodId,
    input.autoLog ? 1 : 0,
    input.remindDays,
    input.provider,
    input.accountLast4,
    input.principalPaise,
    input.rateBp,
    input.supportPhone,
    input.supportEmail,
    input.note,
  ];
}

const RECURRING_FIELDS = `name, kind, icon, tint, amount_paise, amount_varies, every_months, first_due, payments_count, category_id,
  payment_method_id, auto_log, remind_days, provider, account_last4, principal_paise, rate_bp, support_phone, support_email, note`;

// `trackedFrom` is the day it was saved: older due dates are never auto-logged,
// so a 10-year-old loan does not fill History with 120 EMIs.
export function createRecurring(input: RecurringInput, trackedFrom: string): string {
  const clean = checkRecurring(input);
  const id = createId();
  db().run(
    `INSERT INTO recurring_payments (id, ${RECURRING_FIELDS}, tracked_from, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, ...recurringParams(clean), trackedFrom, Date.now()],
  );
  bumpDataVersion();
  return id;
}

// `trackedFrom` moves forward when the schedule changes, so the new due dates
// before it are not logged a second time.
export function updateRecurring(id: string, input: RecurringInput, trackedFrom?: string): void {
  const clean = checkRecurring(input);
  const assignments = RECURRING_FIELDS.split(',')
    .map((field) => `${field.trim()} = ?`)
    .join(', ');
  db().run(`UPDATE recurring_payments SET ${assignments} WHERE id = ?`, [...recurringParams(clean), id]);
  if (trackedFrom) db().run('UPDATE recurring_payments SET tracked_from = MAX(tracked_from, ?) WHERE id = ?', [trackedFrom, id]);
  bumpDataVersion();
}

// Its due dates go too; logged expenses stay in History as normal expenses.
export function deleteRecurring(id: string): void {
  db().run('DELETE FROM recurring_payments WHERE id = ?', [id]);
  bumpDataVersion();
}

// ── Due dates (occurrences) ───────────────────────────────────────────────

interface OccurrenceRecord {
  recurringId: string;
  dueOn: string;
  status: string;
  transactionId: string | null;
  amountPaise: number | null;
}

function toStatus(value: string): OccurrenceStatus {
  return (Object.values(OccurrenceStatus) as string[]).includes(value) ? (value as OccurrenceStatus) : OccurrenceStatus.Manual;
}

// The amount is the linked expense's (the user's share), so an edit in
// History changes the plan too.
const OCCURRENCE_SELECT = `
  SELECT o.recurring_id AS recurringId, o.due_on AS dueOn, o.status, o.transaction_id AS transactionId,
         COALESCE(${SPEND_EXPR}, o.amount_paise) AS amountPaise
  FROM recurring_occurrences o LEFT JOIN transactions t ON t.id = o.transaction_id`;

export function listOccurrences(fromKey: string, toKey: string, recurringId?: string): Occurrence[] {
  const filter = recurringId ? ' AND o.recurring_id = ?' : '';
  const params = recurringId ? [fromKey, toKey, recurringId] : [fromKey, toKey];
  return db()
    .all<OccurrenceRecord>(`${OCCURRENCE_SELECT} WHERE o.due_on >= ? AND o.due_on < ?${filter} ORDER BY o.due_on`, params)
    .map((record) => ({ ...record, status: toStatus(record.status) }));
}

export function getOccurrenceForTransaction(transactionId: string): Occurrence | null {
  const record = db().get<OccurrenceRecord>(`${OCCURRENCE_SELECT} WHERE o.transaction_id = ?`, [transactionId]);
  return record ? { ...record, status: toStatus(record.status) } : null;
}

export function setOccurrence(occurrence: Occurrence): void {
  db().run(
    `INSERT INTO recurring_occurrences (recurring_id, due_on, status, transaction_id, amount_paise, updated_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (recurring_id, due_on) DO UPDATE SET status = excluded.status, transaction_id = excluded.transaction_id,
       amount_paise = excluded.amount_paise, updated_at = excluded.updated_at`,
    [occurrence.recurringId, occurrence.dueOn, occurrence.status, occurrence.transactionId, occurrence.amountPaise, Date.now()],
  );
  bumpDataVersion();
}

// Back to "nothing happened yet".
export function clearOccurrence(recurringId: string, dueOn: string): void {
  db().run('DELETE FROM recurring_occurrences WHERE recurring_id = ? AND due_on = ?', [recurringId, dueOn]);
  bumpDataVersion();
}

// ── Future expenses ───────────────────────────────────────────────────────

interface FutureRecord extends Omit<FutureExpense, 'tint'> {
  tint: string;
}

const FUTURE_COLUMNS = `id, name, icon, tint, amount_paise AS amountPaise, due_on AS dueOn, category_id AS categoryId, activity_id AS activityId,
  reserve_from AS reserveFrom, reserved_before_paise AS reservedBeforePaise, done_on AS doneOn, note, created_at AS createdAt`;

function toFuture(record: FutureRecord): FutureExpense {
  return { ...record, tint: toTint(record.tint) };
}

export function listFutureExpenses(): FutureExpense[] {
  return db().all<FutureRecord>(`SELECT ${FUTURE_COLUMNS} FROM future_expenses ORDER BY done_on IS NOT NULL, due_on, created_at`).map(toFuture);
}

export function getFutureExpense(id: string): FutureExpense | null {
  const record = db().get<FutureRecord>(`SELECT ${FUTURE_COLUMNS} FROM future_expenses WHERE id = ?`, [id]);
  return record ? toFuture(record) : null;
}

export type FutureInput = Pick<FutureExpense, 'name' | 'icon' | 'tint' | 'amountPaise' | 'dueOn' | 'categoryId' | 'activityId' | 'note'>;
export type ReservePlan = Pick<FutureExpense, 'reserveFrom' | 'reservedBeforePaise'>;

function checkFuture(input: FutureInput): FutureInput {
  assertAmount(input.amountPaise);
  return { ...input, name: cleanName(input.name), note: input.note.trim() };
}

export function createFutureExpense(input: FutureInput, plan: ReservePlan): string {
  const clean = checkFuture(input);
  const id = createId();
  db().run(
    `INSERT INTO future_expenses (id, name, icon, tint, amount_paise, due_on, category_id, activity_id, reserve_from, reserved_before_paise, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [id, clean.name, clean.icon, clean.tint, clean.amountPaise, clean.dueOn, clean.categoryId, clean.activityId, plan.reserveFrom, plan.reservedBeforePaise, clean.note, Date.now()],
  );
  bumpDataVersion();
  return id;
}

export function updateFutureExpense(id: string, input: FutureInput, plan: ReservePlan): void {
  const clean = checkFuture(input);
  db().run(
    `UPDATE future_expenses SET name = ?, icon = ?, tint = ?, amount_paise = ?, due_on = ?, category_id = ?, activity_id = ?,
       reserve_from = ?, reserved_before_paise = ?, note = ? WHERE id = ?`,
    [clean.name, clean.icon, clean.tint, clean.amountPaise, clean.dueOn, clean.categoryId, clean.activityId, plan.reserveFrom, plan.reservedBeforePaise, clean.note, id],
  );
  bumpDataVersion();
}

// `null` opens it again.
export function setFutureDone(id: string, doneOn: string | null): void {
  db().run('UPDATE future_expenses SET done_on = ? WHERE id = ?', [doneOn, id]);
  bumpDataVersion();
}

// Its expenses stay, as normal expenses.
export function deleteFutureExpense(id: string): void {
  db().run('DELETE FROM future_expenses WHERE id = ?', [id]);
  bumpDataVersion();
}

// ── Spends ────────────────────────────────────────────────────────────────

const LINKED_TO_DUE_DATE = 'EXISTS (SELECT 1 FROM recurring_occurrences o WHERE o.transaction_id = t.id)';
const LINKED_TO_FUTURE = `(t.future_expense_id IS NOT NULL OR t.activity_id IN (SELECT activity_id FROM future_expenses WHERE activity_id IS NOT NULL))`;

// What the user spent in [startMs, endMs), leaving out expenses that pay a
// recurring due date or a future expense: the plan counts those already.
export function unlinkedSpend(startMs: number, endMs: number): number {
  return (
    db().get<{ total: number | null }>(
      `SELECT SUM(${SPEND_EXPR}) AS total FROM transactions t
       WHERE t.occurred_at >= ? AND t.occurred_at < ? AND NOT ${LINKED_TO_DUE_DATE} AND NOT ${LINKED_TO_FUTURE}`,
      [startMs, endMs],
    )?.total ?? 0
  );
}

export interface LooseExpense {
  id: string;
  amountPaise: number;
  categoryId: string;
  paymentMethodId: string | null;
  occurredAt: number;
}

// Expenses in [startMs, endMs) that pay nothing in the plan yet: a bank SMS
// or a spoken "rent 20000" that a due date can take as its payment.
export function looseExpenses(startMs: number, endMs: number): LooseExpense[] {
  return db().all<LooseExpense>(
    `SELECT t.id, t.amount_paise AS amountPaise, t.category_id AS categoryId, t.payment_method_id AS paymentMethodId, t.occurred_at AS occurredAt
     FROM transactions t
     WHERE t.occurred_at >= ? AND t.occurred_at < ? AND t.future_expense_id IS NULL AND NOT ${LINKED_TO_DUE_DATE}
     ORDER BY t.occurred_at`,
    [startMs, endMs],
  );
}

// What expenses that pay a recurring due date (EMIs, rent, bills) add up
// to in [startMs, endMs): the part of a month's spending that the plan
// already promised.
export function dueDateSpend(startMs: number, endMs: number): number {
  return (
    db().get<{ total: number | null }>(
      `SELECT SUM(${SPEND_EXPR}) AS total FROM transactions t WHERE t.occurred_at >= ? AND t.occurred_at < ? AND ${LINKED_TO_DUE_DATE}`,
      [startMs, endMs],
    )?.total ?? 0
  );
}

// Spends that belong to one future expense: linked to it, or in its activity.
export function futureSpend(future: Pick<FutureExpense, 'id' | 'activityId'>, startMs: number, endMs: number): number {
  return (
    db().get<{ total: number | null }>(
      `SELECT SUM(${SPEND_EXPR}) AS total FROM transactions t
       WHERE t.occurred_at >= ? AND t.occurred_at < ? AND NOT ${LINKED_TO_DUE_DATE}
         AND (t.future_expense_id = ? OR (t.future_expense_id IS NULL AND ? IS NOT NULL AND t.activity_id = ?))`,
      [startMs, endMs, future.id, future.activityId, future.activityId],
    )?.total ?? 0
  );
}

// The full amounts charged to a card in [startMs, endMs). A card is charged
// the whole bill, even when the user's share of a split is smaller.
export function cardSpend(methodId: string, startMs: number, endMs: number): number {
  return (
    db().get<{ total: number | null }>(
      'SELECT SUM(amount_paise) AS total FROM transactions WHERE payment_method_id = ? AND occurred_at >= ? AND occurred_at < ?',
      [methodId, startMs, endMs],
    )?.total ?? 0
  );
}

// The time of the oldest expense, or null with none: "usual spend" starts there.
export function firstTransactionTime(): number | null {
  return db().get<{ first: number | null }>('SELECT MIN(occurred_at) AS first FROM transactions')?.first ?? null;
}

// ── Card bill amounts ─────────────────────────────────────────────────────

export function listCardBillAmounts(): CardBillAmount[] {
  return db().all<CardBillAmount>('SELECT method_id AS methodId, due_on AS dueOn, amount_paise AS amountPaise FROM card_bill_amounts');
}

// `null` goes back to the amount from logged spends.
export function setCardBillAmount(methodId: string, dueOn: string, amountPaise: number | null): void {
  if (amountPaise === null) {
    db().run('DELETE FROM card_bill_amounts WHERE method_id = ? AND due_on = ?', [methodId, dueOn]);
  } else {
    assertAmount(amountPaise);
    db().run(
      'INSERT INTO card_bill_amounts (method_id, due_on, amount_paise) VALUES (?, ?, ?) ON CONFLICT (method_id, due_on) DO UPDATE SET amount_paise = excluded.amount_paise',
      [methodId, dueOn, amountPaise],
    );
  }
  bumpDataVersion();
}
