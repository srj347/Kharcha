import { addDays, dayKey, onOrAfter, onOrBefore, startOfDay } from '@/shared/utils/date';

// Pure date helpers for credit card bills. The user saves two days of the
// month: when the bank makes the bill (statement day) and when it is due.
// All dates are local midnights.

const MS_PER_DAY = 24 * 60 * 60 * 1000;

// Bills due in this many days or fewer show in "Bills due soon".
export const DUE_SOON_DAYS = 14;
// Bills due in this many days or fewer show in the warning colour.
export const DUE_URGENT_DAYS = 5;

export interface BillingDates {
  nextStatement: number | null; // today or later
  nextDue: number | null; // today or later
}

// The next statement date, and the due date of the latest bill. When that
// bill's due date has passed, the due date of the next bill.
export function billingDates(statementDay: number | null, dueDay: number | null, now: number): BillingDates {
  const today = startOfDay(now);
  const nextStatement = statementDay ? onOrAfter(today, statementDay) : null;
  let nextDue: Date | null = null;
  if (dueDay && statementDay) {
    const lastStatement = onOrBefore(today, statementDay);
    nextDue = onOrAfter(addDays(lastStatement, 1), dueDay);
    if (nextDue < today) nextDue = onOrAfter(addDays(onOrAfter(addDays(today, 1), statementDay), 1), dueDay);
  } else if (dueDay) {
    nextDue = onOrAfter(today, dueDay);
  }
  return { nextStatement: nextStatement?.getTime() ?? null, nextDue: nextDue?.getTime() ?? null };
}

// True when the user marked the bill due on `nextDue` as paid.
export function isBillPaid(billPaidFor: string | null, nextDue: number | null): boolean {
  return billPaidFor !== null && nextDue !== null && billPaidFor === dayKey(nextDue);
}

// Whole days from today to `time` (0 = today).
export function daysUntil(time: number, now: number): number {
  return Math.round((startOfDay(time).getTime() - startOfDay(now).getTime()) / MS_PER_DAY);
}

// "today", "tomorrow", "in 5 days"
export function relativeDays(days: number): string {
  if (days <= 0) return 'today';
  if (days === 1) return 'tomorrow';
  return `in ${days} days`;
}
