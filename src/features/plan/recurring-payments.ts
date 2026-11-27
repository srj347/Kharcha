import { clearOccurrence, getOccurrenceForTransaction, getRecurring, listIncomes, listOccurrences, listRecurring, looseExpenses, setOccurrence, type LooseExpense } from '@/db/plan.repo';
import { addTransaction, deleteTransaction, getTransaction, type NewTransaction } from '@/db/transactions.repo';
import { OccurrenceStatus, TransactionSource, type RecurringPayment, type TransactionRow } from '@/db/types';
import { addDays, dayKey, fromDayKey } from '@/shared/utils/date';

import { dueDates, indexOccurrences, periodContaining, salaryDayOf } from './plan-math';

// What happens on a due date: the auto-log when the app opens, a bank SMS
// that pays it, and the user's taps (mark paid, skip, undo).

// Due dates older than this are not auto-logged, even after a long break.
const CATCH_UP_DAYS = 45;
// An expense or bank SMS this many days before or after a due date can pay it.
const MATCH_WINDOW_DAYS = 3;
// A logged payment gets this clock time on its due date (unless that is later than now).
const LOG_HOUR = 9;

export interface LoggedPayment {
  recurringId: string;
  dueOn: string;
  transaction: TransactionRow;
}

function loggedTime(dueOn: string, now: number): number {
  const time = fromDayKey(dueOn);
  time.setHours(LOG_HOUR);
  return Math.min(time.getTime(), now);
}

function logPayment(recurring: RecurringPayment, dueOn: string, amountPaise: number, occurredAt: number, extra: Partial<NewTransaction> = {}): TransactionRow {
  const transaction = addTransaction({
    amountPaise,
    categoryId: recurring.categoryId,
    paymentMethodId: recurring.paymentMethodId,
    note: recurring.name,
    source: TransactionSource.Manual,
    occurredAt,
    ...extra,
  });
  setOccurrence({ recurringId: recurring.id, dueOn, status: OccurrenceStatus.Paid, transactionId: transaction.id, amountPaise: transaction.amountPaise });
  return transaction;
}

// The expense that already paid a due date: the same amount (near the
// estimate, same account and category, for a changing bill) within a few
// days, from an account that does not contradict the payment's own. Round
// amounts are common, so the amount alone is not enough: the category must
// match too, or both must name the same account.
function findPayingExpense(recurring: RecurringPayment, dueOn: string, taken: Set<string>): LooseExpense | null {
  const day = fromDayKey(dueOn);
  const candidates = looseExpenses(addDays(day, -MATCH_WINDOW_DAYS).getTime(), addDays(day, MATCH_WINDOW_DAYS + 1).getTime());
  const fits = candidates.filter(
    (expense) =>
      !taken.has(expense.id) &&
      !(recurring.paymentMethodId && expense.paymentMethodId && recurring.paymentMethodId !== expense.paymentMethodId) &&
      (expense.categoryId === recurring.categoryId || (recurring.paymentMethodId !== null && recurring.paymentMethodId === expense.paymentMethodId)) &&
      amountFits(recurring, { amountPaise: expense.amountPaise, paymentMethodId: expense.paymentMethodId, categoryId: expense.categoryId }),
  );
  return fits.sort((a, b) => Math.abs(a.occurredAt - day.getTime()) - Math.abs(b.occurredAt - day.getTime()))[0] ?? null;
}

// Runs when the app opens (iOS runs no code on a due date). For each due
// date that has come and that nothing paid yet, in this order:
// 1. an expense already saved for it (a bank SMS, a spoken "rent 20000") becomes its payment;
// 2. a date before the payment was saved counts as paid outside Kharcha;
// 3. a fixed amount with "Add to my expenses" is logged.
// Returns what was logged in step 3, for the Undo toast.
export function catchUpRecurring(now: number): LoggedPayment[] {
  const todayKey = dayKey(now);
  const tomorrowKey = dayKey(addDays(fromDayKey(todayKey), 1).getTime());
  const oldestKey = dayKey(addDays(fromDayKey(todayKey), -CATCH_UP_DAYS).getTime());
  const periodStart = periodContaining(todayKey, salaryDayOf(listIncomes())).start;
  const occurrences = indexOccurrences(listOccurrences(oldestKey < periodStart ? oldestKey : periodStart, tomorrowKey));
  const taken = new Set<string>();
  const logged: LoggedPayment[] = [];
  listRecurring().forEach((recurring) => {
    // Dates before tracking only matter in the current plan month.
    const earliest = recurring.trackedFrom < periodStart ? recurring.trackedFrom : periodStart;
    const from = earliest > oldestKey ? earliest : oldestKey;
    dueDates(recurring, from, tomorrowKey)
      .filter((dueOn) => !occurrences.has(`${recurring.id}|${dueOn}`))
      .forEach((dueOn) => {
        const paying = findPayingExpense(recurring, dueOn, taken);
        if (paying) {
          taken.add(paying.id);
          setOccurrence({ recurringId: recurring.id, dueOn, status: OccurrenceStatus.Paid, transactionId: paying.id, amountPaise: paying.amountPaise });
        } else if (dueOn < recurring.trackedFrom) {
          setOccurrence({ recurringId: recurring.id, dueOn, status: OccurrenceStatus.Paid, transactionId: null, amountPaise: null });
        } else if (recurring.autoLog && !recurring.amountVaries) {
          logged.push({ recurringId: recurring.id, dueOn, transaction: logPayment(recurring, dueOn, recurring.amountPaise, loggedTime(dueOn, now)) });
        }
      });
  });
  return logged;
}

// Undo of an auto-log: the expense goes, and the due date waits for a tap, so
// the next app open does not log it again.
export function undoLogged(payments: LoggedPayment[]): void {
  payments.forEach((payment) => {
    deleteTransaction(payment.transaction.id);
    setOccurrence({ recurringId: payment.recurringId, dueOn: payment.dueOn, status: OccurrenceStatus.Manual, transactionId: null, amountPaise: null });
  });
}

// Deletes an expense; when it paid a due date, that date waits for a tap
// again (and is not logged again). For Undo of a bank SMS batch.
export function deleteExpenseAndUnpay(transactionId: string): void {
  const occurrence = getOccurrenceForTransaction(transactionId);
  deleteTransaction(transactionId);
  if (occurrence) {
    setOccurrence({ recurringId: occurrence.recurringId, dueOn: occurrence.dueOn, status: OccurrenceStatus.Manual, transactionId: null, amountPaise: null });
  }
}

// "Mark paid" from the plan: logs the expense (or, for a plan-only payment,
// only records the amount).
export function markPaid(recurringId: string, dueOn: string, amountPaise: number, now: number): TransactionRow | null {
  const recurring = getRecurring(recurringId);
  if (!recurring) return null;
  if (!recurring.autoLog) {
    setOccurrence({ recurringId, dueOn, status: OccurrenceStatus.Paid, transactionId: null, amountPaise });
    return null;
  }
  return logPayment(recurring, dueOn, amountPaise, loggedTime(dueOn, now));
}

export function skipDue(recurringId: string, dueOn: string): void {
  setOccurrence({ recurringId, dueOn, status: OccurrenceStatus.Skipped, transactionId: null, amountPaise: null });
}

// Undoes "paid" or "skipped". A logged expense is deleted with it.
export function resetDue(recurringId: string, dueOn: string, transactionId: string | null): void {
  if (transactionId) deleteTransaction(transactionId);
  // A due date that already passed would be logged again at once; it waits for a tap instead.
  if (dueOn <= dayKey(Date.now())) {
    setOccurrence({ recurringId, dueOn, status: OccurrenceStatus.Manual, transactionId: null, amountPaise: null });
  } else {
    clearOccurrence(recurringId, dueOn);
  }
}

// ── Bank SMS ──────────────────────────────────────────────────────────────

export interface SmsInput {
  amountPaise: number;
  receivedAt: number;
  paymentMethodId: string | null;
  categoryId: string | null;
}

export type SmsMatch =
  | { kind: 'duplicate' } // the payment was already logged (auto-log came first)
  | { kind: 'pay'; recurring: RecurringPayment; dueOn: string };

function amountFits(recurring: RecurringPayment, sms: Pick<SmsInput, 'amountPaise' | 'paymentMethodId' | 'categoryId'>): boolean {
  if (!recurring.amountVaries) return recurring.amountPaise === sms.amountPaise;
  // A bill that changes: the account and the category must both match, and
  // the amount must be near the estimate.
  return (
    recurring.paymentMethodId !== null &&
    recurring.paymentMethodId === sms.paymentMethodId &&
    recurring.categoryId === sms.categoryId &&
    sms.amountPaise >= recurring.amountPaise / 2 &&
    sms.amountPaise <= recurring.amountPaise * 2
  );
}

// The due date a bank debit SMS pays, closest first. A different account
// from the one the payment is saved with never matches.
export function matchRecurringSms(sms: SmsInput): SmsMatch | null {
  const day = fromDayKey(dayKey(sms.receivedAt));
  const fromKey = dayKey(addDays(day, -MATCH_WINDOW_DAYS).getTime());
  const toKey = dayKey(addDays(day, MATCH_WINDOW_DAYS + 1).getTime());
  const smsKey = dayKey(sms.receivedAt);
  const occurrences = indexOccurrences(listOccurrences(fromKey, toKey));

  const candidates = listRecurring()
    .filter((recurring) => !(recurring.paymentMethodId && sms.paymentMethodId && recurring.paymentMethodId !== sms.paymentMethodId))
    .filter((recurring) => amountFits(recurring, sms))
    .flatMap((recurring) => dueDates(recurring, fromKey, toKey).map((dueOn) => ({ recurring, dueOn })))
    .sort((a, b) => Math.abs(fromDayKey(a.dueOn).getTime() - fromDayKey(smsKey).getTime()) - Math.abs(fromDayKey(b.dueOn).getTime() - fromDayKey(smsKey).getTime()));

  for (const { recurring, dueOn } of candidates) {
    const occurrence = occurrences.get(`${recurring.id}|${dueOn}`);
    if (occurrence?.status === OccurrenceStatus.Skipped) continue;
    if (occurrence?.status === OccurrenceStatus.Paid) {
      // Paid by the auto-log or a tap: this SMS is the same payment.
      // Paid by another SMS: a second payment of the same amount, not this one.
      if (occurrence.transactionId === null || getTransaction(occurrence.transactionId)?.source !== TransactionSource.Sms) return { kind: 'duplicate' };
      continue;
    }
    return { kind: 'pay', recurring, dueOn };
  }
  return null;
}

// Pays the due date with the SMS: logs the expense with the payment's own
// name and category, or for a plan-only payment records only the amount.
export function payFromSms(match: Extract<SmsMatch, { kind: 'pay' }>, sms: SmsInput, rawText: string): TransactionRow | null {
  const { recurring, dueOn } = match;
  if (!recurring.autoLog) {
    setOccurrence({ recurringId: recurring.id, dueOn, status: OccurrenceStatus.Paid, transactionId: null, amountPaise: sms.amountPaise });
    return null;
  }
  return logPayment(recurring, dueOn, sms.amountPaise, sms.receivedAt, {
    paymentMethodId: sms.paymentMethodId ?? recurring.paymentMethodId,
    source: TransactionSource.Sms,
    rawText,
  });
}
