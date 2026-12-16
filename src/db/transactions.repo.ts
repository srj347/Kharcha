import { createId } from '@/shared/utils/id';
import { MAX_AMOUNT_PAISE } from '@/shared/utils/money';

import { bumpDataVersion } from './data-version';
import { rebalance } from './split-math';
import { db, type SqlValue } from './sql-adapter';
import {
  CATEGORY_TINTS,
  SplitMode,
  TransactionSource,
  type CategoryTint,
  type CategoryTotal,
  type MonthTotal,
  type TransactionRow,
} from './types';

// One bucketing rule for every screen: SQLite local time.
const DAY_EXPR = "strftime('%Y-%m-%d', t.occurred_at / 1000, 'unixepoch', 'localtime')";
const MONTH_EXPR = "strftime('%Y-%m', t.occurred_at / 1000, 'unixepoch', 'localtime')";
// What the user spent: their share of a split expense, else the full amount.
// Every total uses this, so a ₹1,200 dinner split three ways counts ₹400.
export const SPEND_EXPR = 'COALESCE(t.my_share_paise, t.amount_paise)';

const SELECT_ROW = `
  SELECT t.id, t.amount_paise AS amountPaise, t.category_id AS categoryId, t.activity_id AS activityId,
         t.payment_method_id AS paymentMethodId, t.note, t.source, t.raw_text AS rawText, t.occurred_at AS occurredAt, t.created_at AS createdAt,
         t.updated_at AS updatedAt, t.my_share_paise AS mySharePaise, t.split_mode AS splitMode,
         c.name AS categoryName, c.icon AS categoryIcon, c.tint AS categoryTint,
         a.name AS activityName, p.label AS paymentMethodLabel,
         (SELECT COUNT(*) FROM bill_items bi WHERE bi.transaction_id = t.id) AS billItemCount
  FROM transactions t
  JOIN categories c ON c.id = t.category_id
  LEFT JOIN activities a ON a.id = t.activity_id
  LEFT JOIN payment_methods p ON p.id = t.payment_method_id`;

interface RowRecord extends Omit<TransactionRow, 'categoryTint' | 'source' | 'splitMode'> {
  categoryTint: string;
  source: string;
  splitMode: string | null;
}

function toTint(value: string): CategoryTint {
  return (CATEGORY_TINTS as readonly string[]).includes(value) ? (value as CategoryTint) : 'slate';
}

function toSource(value: string): TransactionSource {
  return (Object.values(TransactionSource) as string[]).includes(value)
    ? (value as TransactionSource)
    : TransactionSource.Manual;
}

function toSplitMode(value: string | null): SplitMode | null {
  if (value === null) return null;
  return value === SplitMode.Custom ? SplitMode.Custom : SplitMode.Equal;
}

function toRow(record: RowRecord): TransactionRow {
  return { ...record, categoryTint: toTint(record.categoryTint), source: toSource(record.source), splitMode: toSplitMode(record.splitMode) };
}

function assertAmount(amountPaise: number): void {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0 || amountPaise > MAX_AMOUNT_PAISE) {
    throw new Error(`Invalid amount: ${amountPaise}`);
  }
}

function assertCategory(categoryId: string): void {
  const found = db().get<{ id: string }>('SELECT id FROM categories WHERE id = ?', [categoryId]);
  if (!found) {
    throw new Error(`Unknown category: ${categoryId}`);
  }
}

function assertActivity(activityId: string | null): void {
  if (activityId === null) return;
  const found = db().get<{ id: string }>('SELECT id FROM activities WHERE id = ?', [activityId]);
  if (!found) {
    throw new Error(`Unknown activity: ${activityId}`);
  }
}

function assertPaymentMethod(paymentMethodId: string | null): void {
  if (paymentMethodId === null) return;
  const found = db().get<{ id: string }>('SELECT id FROM payment_methods WHERE id = ?', [paymentMethodId]);
  if (!found) {
    throw new Error(`Unknown payment method: ${paymentMethodId}`);
  }
}

export interface NewTransaction {
  amountPaise: number;
  categoryId: string;
  activityId?: string | null;
  paymentMethodId?: string | null;
  futureExpenseId?: string | null; // pays a future expense from the plan
  note: string;
  source: TransactionSource;
  rawText?: string | null;
  occurredAt?: number;
}

export function addTransaction(input: NewTransaction): TransactionRow {
  const id = insertTransaction(input);
  bumpDataVersion();
  const saved = getTransaction(id);
  if (!saved) {
    throw new Error('Transaction was not saved.');
  }
  return saved;
}

// Checks and inserts one expense; returns its id. Runs inside the caller's
// database transaction when there is one (bills.repo.ts), and does not bump
// the data version.
export function insertTransaction(input: NewTransaction): string {
  assertAmount(input.amountPaise);
  assertCategory(input.categoryId);
  assertActivity(input.activityId ?? null);
  assertPaymentMethod(input.paymentMethodId ?? null);
  const now = Date.now();
  const id = createId();
  db().run(
    `INSERT INTO transactions (id, amount_paise, category_id, activity_id, payment_method_id, future_expense_id, note, source, raw_text, occurred_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.amountPaise,
      input.categoryId,
      input.activityId ?? null,
      input.paymentMethodId ?? null,
      input.futureExpenseId ?? null,
      input.note.trim(),
      input.source,
      input.rawText ?? null,
      input.occurredAt ?? now,
      now,
      now,
    ],
  );
  return id;
}

export interface TransactionChanges {
  amountPaise: number;
  categoryId: string;
  activityId: string | null;
  paymentMethodId: string | null;
  note: string;
  occurredAt: number;
}

export interface UpdateResult {
  splitReset: boolean; // a custom split no longer fitted the new amount and is now equal
}

export function updateTransaction(id: string, changes: TransactionChanges): UpdateResult {
  assertAmount(changes.amountPaise);
  assertCategory(changes.categoryId);
  assertActivity(changes.activityId);
  assertPaymentMethod(changes.paymentMethodId);
  let splitReset = false;
  db().transaction(() => {
    const before = getTransaction(id);
    // A bill's total comes from its items: saveBill changes it.
    if (before && before.billItemCount > 0 && before.amountPaise !== changes.amountPaise) {
      throw new Error('Change the total of a bill in the bill editor.');
    }
    db().run(
      'UPDATE transactions SET amount_paise = ?, category_id = ?, activity_id = ?, payment_method_id = ?, note = ?, occurred_at = ?, updated_at = ? WHERE id = ?',
      [changes.amountPaise, changes.categoryId, changes.activityId, changes.paymentMethodId, changes.note.trim(), changes.occurredAt, Date.now(), id],
    );
    if (before?.splitMode && before.mySharePaise !== null && before.amountPaise !== changes.amountPaise) {
      splitReset = rebalanceSplit(id, changes.amountPaise, before.splitMode, before.mySharePaise);
    }
  });
  bumpDataVersion();
  return { splitReset };
}

// Keeps a split adding up to the expense after its amount changes.
function rebalanceSplit(id: string, amountPaise: number, mode: SplitMode, mySharePaise: number): boolean {
  const shares = db().all<{ personId: string; sharePaise: number }>(
    'SELECT person_id AS personId, share_paise AS sharePaise FROM split_shares WHERE transaction_id = ? ORDER BY position',
    [id],
  );
  if (shares.length === 0) return false;
  const next = rebalance(
    amountPaise,
    mode,
    mySharePaise,
    shares.map((share) => share.sharePaise),
  );
  db().run('UPDATE transactions SET my_share_paise = ?, split_mode = ? WHERE id = ?', [next.mySharePaise, next.mode, id]);
  shares.forEach((share, index) => {
    db().run('UPDATE split_shares SET share_paise = ? WHERE transaction_id = ? AND person_id = ?', [next.sharesPaise[index], id, share.personId]);
  });
  return next.reset;
}

export function deleteTransaction(id: string): void {
  db().run('DELETE FROM transactions WHERE id = ?', [id]);
  bumpDataVersion();
}

export function getTransaction(id: string): TransactionRow | null {
  const record = db().get<RowRecord>(`${SELECT_ROW} WHERE t.id = ?`, [id]);
  return record ? toRow(record) : null;
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (match) => `\\${match}`);
}

export interface ListOptions {
  search?: string; // matches the note and the category name
  searchActivities?: boolean; // the search also matches the activity name
  activityId?: string;
  categoryId?: string;
  limit: number;
  offset?: number;
}

export function listTransactions(options: ListOptions): TransactionRow[] {
  const params: SqlValue[] = [];
  const conditions: string[] = [];
  const search = options.search?.trim();
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    const fields = options.searchActivities ? ['t.note', 'c.name', 'a.name'] : ['t.note', 'c.name'];
    conditions.push(`(${fields.map((field) => `${field} LIKE ? ESCAPE '\\'`).join(' OR ')})`);
    params.push(...fields.map(() => pattern));
  }
  if (options.activityId) {
    conditions.push('t.activity_id = ?');
    params.push(options.activityId);
  }
  if (options.categoryId) {
    conditions.push('t.category_id = ?');
    params.push(options.categoryId);
  }
  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  params.push(options.limit, options.offset ?? 0);
  return db()
    .all<RowRecord>(`${SELECT_ROW} ${where} ORDER BY t.occurred_at DESC, t.created_at DESC LIMIT ? OFFSET ?`, params)
    .map(toRow);
}

// Total spent per local day, for the given day keys (YYYY-MM-DD).
export function dayTotals(dayKeys: string[]): Record<string, number> {
  if (dayKeys.length === 0) return {};
  const placeholders = dayKeys.map(() => '?').join(', ');
  const rows = db().all<{ day: string; total: number }>(
    `SELECT ${DAY_EXPR} AS day, SUM(${SPEND_EXPR}) AS total
     FROM transactions t WHERE ${DAY_EXPR} IN (${placeholders}) GROUP BY day`,
    dayKeys,
  );
  return Object.fromEntries(rows.map((row) => [row.day, row.total]));
}

export function dayTotal(dayKeyValue: string): number {
  return dayTotals([dayKeyValue])[dayKeyValue] ?? 0;
}

export interface DaySpend {
  label: string; // the note, else the category name
  spendPaise: number; // the user's share, as in every total
  planned: boolean; // linked to a recurring payment due date (EMI, rent, bill)
}

// Every expense of one local day, largest spend first.
export function daySpends(dayKeyValue: string): DaySpend[] {
  return db()
    .all<{ label: string; spendPaise: number; planned: number }>(
      `SELECT CASE WHEN TRIM(t.note) = '' THEN c.name ELSE TRIM(t.note) END AS label, ${SPEND_EXPR} AS spendPaise,
              EXISTS (SELECT 1 FROM recurring_occurrences o WHERE o.transaction_id = t.id) AS planned
       FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE ${DAY_EXPR} = ?
       ORDER BY spendPaise DESC, t.occurred_at DESC`,
      [dayKeyValue],
    )
    .map((row) => ({ label: row.label, spendPaise: row.spendPaise, planned: row.planned === 1 }));
}

export function monthCategoryTotals(monthKeyValue: string): CategoryTotal[] {
  return db()
    .all<Omit<CategoryTotal, 'tint'> & { tint: string }>(
      `SELECT c.id AS categoryId, c.name, c.icon, c.tint, SUM(${SPEND_EXPR}) AS totalPaise
       FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE ${MONTH_EXPR} = ?
       GROUP BY c.id HAVING totalPaise > 0 ORDER BY totalPaise DESC, c.sort_order`,
      [monthKeyValue],
    )
    .map((row) => ({ ...row, tint: toTint(row.tint) }));
}

// All-time totals per category for one activity, largest first.
export function activityCategoryTotals(activityId: string): CategoryTotal[] {
  return db()
    .all<Omit<CategoryTotal, 'tint'> & { tint: string }>(
      `SELECT c.id AS categoryId, c.name, c.icon, c.tint, SUM(${SPEND_EXPR}) AS totalPaise
       FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE t.activity_id = ?
       GROUP BY c.id HAVING totalPaise > 0 ORDER BY totalPaise DESC, c.sort_order`,
      [activityId],
    )
    .map((row) => ({ ...row, tint: toTint(row.tint) }));
}

// Totals for each requested month key, in the same order, zero when empty.
export function monthTotals(monthKeys: string[]): MonthTotal[] {
  if (monthKeys.length === 0) return [];
  const placeholders = monthKeys.map(() => '?').join(', ');
  const rows = db().all<{ month: string; total: number }>(
    `SELECT ${MONTH_EXPR} AS month, SUM(${SPEND_EXPR}) AS total
     FROM transactions t WHERE ${MONTH_EXPR} IN (${placeholders}) GROUP BY month`,
    monthKeys,
  );
  const byMonth = new Map(rows.map((row) => [row.month, row.total]));
  return monthKeys.map((key) => ({ monthKey: key, totalPaise: byMonth.get(key) ?? 0 }));
}

export interface NoteCategoryExample {
  note: string;
  categoryName: string;
}

// The user's most recent distinct notes and the category they used, newest
// first. The AI prompt uses these as examples of how this user categorises.
export function recentNoteExamples(limit: number): NoteCategoryExample[] {
  return db().all<NoteCategoryExample>(
    `SELECT note, categoryName FROM (
       SELECT t.note AS note, c.name AS categoryName, t.updated_at AS updatedAt, t.rowid AS rowOrder,
              ROW_NUMBER() OVER (PARTITION BY LOWER(t.note) ORDER BY t.updated_at DESC, t.rowid DESC) AS rank
       FROM transactions t JOIN categories c ON c.id = t.category_id
       WHERE t.note != '' AND c.archived = 0
     )
     WHERE rank = 1
     ORDER BY updatedAt DESC, rowOrder DESC
     LIMIT ?`,
    [limit],
  );
}

export function countTransactions(): number {
  return db().get<{ count: number }>('SELECT COUNT(*) AS count FROM transactions')?.count ?? 0;
}
