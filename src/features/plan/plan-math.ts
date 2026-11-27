import type { FutureExpense, Income, Occurrence, RecurringPayment } from '@/db/types';
import { IncomeRepeat, OccurrenceStatus } from '@/db/types';
import { addDays, dayInMonth, dayKey, fromDayKey, onOrAfter, onOrBefore } from '@/shared/utils/date';

// Pure rules of the plan. No database access, so every rule has a unit test.
//
// The plan month runs from one salary day to the day before the next one
// (the calendar month when no salary is saved). For each plan month:
//
//   free = income − recurring payments − set aside − spent − card bill gap
//
// - Recurring payments count in full, paid or not. An expense linked to a due
//   date is not counted again in "spent".
// - Credit card spends count when they happen. A card bill is those same
//   spends, so it is never subtracted again; only a typed bill amount that is
//   more than the logged spends adds the gap.
// - A future expense is set aside in equal parts, one per plan month, up to
//   its date. Expenses linked to it are not counted in "spent" up to its
//   amount, because the parts already paid for them.

export interface PlanPeriod {
  start: string; // day key, first day
  end: string; // day key, first day of the next period (not in this one)
}

const MAX_PERIODS = 600; // 50 years: a guard for loops over periods
const RUPEE = 100;

export function inPeriod(key: string, period: PlanPeriod): boolean {
  return key >= period.start && key < period.end;
}

function periodStartingOn(start: Date, salaryDay: number): PlanPeriod {
  return { start: dayKey(start.getTime()), end: dayKey(onOrAfter(addDays(start, 1), salaryDay).getTime()) };
}

// The plan month that contains the day `key`.
export function periodContaining(key: string, salaryDay: number | null): PlanPeriod {
  const day = salaryDay ?? 1;
  return periodStartingOn(onOrBefore(fromDayKey(key), day), day);
}

export function nextPeriod(period: PlanPeriod, salaryDay: number | null): PlanPeriod {
  return periodContaining(period.end, salaryDay);
}

// `count` periods, starting with `first`.
export function periodsFrom(first: PlanPeriod, count: number, salaryDay: number | null): PlanPeriod[] {
  const periods = [first];
  while (periods.length < count) periods.push(nextPeriod(periods[periods.length - 1], salaryDay));
  return periods;
}

export function previousPeriod(period: PlanPeriod, salaryDay: number | null): PlanPeriod {
  return periodContaining(dayKey(addDays(fromDayKey(period.start), -1).getTime()), salaryDay);
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function daysBetween(fromKey: string, toKey: string): number {
  return Math.round((fromDayKey(toKey).getTime() - fromDayKey(fromKey).getTime()) / MS_PER_DAY);
}

// Days left in the period, today included.
export function daysLeft(todayKey: string, period: PlanPeriod): number {
  return Math.max(1, daysBetween(todayKey, period.end));
}

// ── Recurring due dates ───────────────────────────────────────────────────

type Schedule = Pick<RecurringPayment, 'firstDue' | 'everyMonths' | 'paymentsCount'>;

function dueDateAt(schedule: Schedule, index: number): string {
  const first = fromDayKey(schedule.firstDue);
  return dayKey(dayInMonth(first.getFullYear(), first.getMonth() + index * schedule.everyMonths, first.getDate()).getTime());
}

function monthsBetween(fromKey: string, toKey: string): number {
  const from = fromDayKey(fromKey);
  const to = fromDayKey(toKey);
  return (to.getFullYear() - from.getFullYear()) * 12 + to.getMonth() - from.getMonth();
}

// Due dates from `fromKey` (included) to `toKey` (not included), oldest first.
export function dueDates(schedule: Schedule, fromKey: string, toKey: string): string[] {
  const dates: string[] = [];
  let index = Math.max(0, Math.floor(monthsBetween(schedule.firstDue, fromKey) / schedule.everyMonths) - 1);
  const last = schedule.paymentsCount ?? Number.POSITIVE_INFINITY;
  for (let guard = 0; index < last && guard < MAX_PERIODS; index += 1, guard += 1) {
    const due = dueDateAt(schedule, index);
    if (due >= toKey) break;
    if (due >= fromKey) dates.push(due);
  }
  return dates;
}

// The first due date on or after `fromKey`, or null when the payments ended.
export function nextDueDate(schedule: Schedule, fromKey: string): string | null {
  const years = (schedule.everyMonths * 2) / 12 + 1;
  const to = dayKey(new Date(fromDayKey(fromKey).getFullYear() + Math.ceil(years), 0, 1).getTime());
  return dueDates(schedule, fromKey, to)[0] ?? null;
}

// How many payments were due on or before `key`.
export function paymentsDueBy(schedule: Schedule, key: string): number {
  if (key < schedule.firstDue) return 0;
  const count = Math.floor(monthsBetween(schedule.firstDue, key) / schedule.everyMonths) + 1;
  // The payment in the last counted month may still be ahead of `key`.
  const adjusted = dueDateAt(schedule, count - 1) > key ? count - 1 : count;
  return schedule.paymentsCount === null ? adjusted : Math.min(adjusted, schedule.paymentsCount);
}

// The day key of the last payment, or null when there is no end.
export function lastDueDate(schedule: Schedule): string | null {
  return schedule.paymentsCount === null ? null : dueDateAt(schedule, schedule.paymentsCount - 1);
}

// ── Recurring status in a period ──────────────────────────────────────────

export enum DueState {
  Upcoming = 'upcoming', // the date is ahead
  Due = 'due', // the date has come; waits for an auto-log, an SMS or a tap
  Paid = 'paid',
  Assumed = 'assumed', // plan only (no auto-log): counted as paid once the date passed
  Skipped = 'skipped',
}

export interface DueItem {
  recurring: RecurringPayment;
  dueOn: string;
  state: DueState;
  amountPaise: number; // what counts in the plan
  transactionId: string | null;
}

function occurrenceKey(recurringId: string, dueOn: string): string {
  return `${recurringId}|${dueOn}`;
}

export function indexOccurrences(occurrences: Occurrence[]): Map<string, Occurrence> {
  return new Map(occurrences.map((occurrence) => [occurrenceKey(occurrence.recurringId, occurrence.dueOn), occurrence]));
}

export function dueItem(recurring: RecurringPayment, dueOn: string, occurrences: Map<string, Occurrence>, todayKey: string): DueItem {
  const occurrence = occurrences.get(occurrenceKey(recurring.id, dueOn));
  const amountPaise = occurrence?.amountPaise ?? recurring.amountPaise;
  const base = { recurring, dueOn, amountPaise, transactionId: occurrence?.transactionId ?? null };
  if (occurrence?.status === OccurrenceStatus.Paid) return { ...base, state: DueState.Paid };
  if (occurrence?.status === OccurrenceStatus.Skipped) return { ...base, state: DueState.Skipped };
  if (dueOn > todayKey) return { ...base, state: DueState.Upcoming };
  if (!recurring.autoLog && occurrence?.status !== OccurrenceStatus.Manual) return { ...base, state: DueState.Assumed };
  return { ...base, state: DueState.Due };
}

// Every due date of every recurring payment from `fromKey` to `toKey`, by date.
export function dueItems(
  recurring: RecurringPayment[],
  occurrences: Map<string, Occurrence>,
  fromKey: string,
  toKey: string,
  todayKey: string,
): DueItem[] {
  return recurring
    .flatMap((payment) => dueDates(payment, fromKey, toKey).map((due) => dueItem(payment, due, occurrences, todayKey)))
    .sort((a, b) => (a.dueOn === b.dueOn ? a.recurring.name.localeCompare(b.recurring.name) : a.dueOn.localeCompare(b.dueOn)));
}

export function countsInPlan(item: DueItem): boolean {
  return item.state !== DueState.Skipped;
}

// ── Income ────────────────────────────────────────────────────────────────

export interface IncomeItem {
  income: Income;
  onDate: string;
}

export function incomeItems(incomes: Income[], fromKey: string, toKey: string): IncomeItem[] {
  return incomes
    .flatMap((income) => {
      if (income.repeat === IncomeRepeat.Once) {
        return income.onDate && income.onDate >= fromKey && income.onDate < toKey ? [{ income, onDate: income.onDate }] : [];
      }
      const from = fromDayKey(fromKey);
      const months = monthsBetween(fromKey, toKey);
      const items: IncomeItem[] = [];
      for (let offset = 0; offset <= months; offset += 1) {
        const onDate = dayKey(dayInMonth(from.getFullYear(), from.getMonth() + offset, income.day ?? 1).getTime());
        if (onDate >= fromKey && onDate < toKey) items.push({ income, onDate });
      }
      return items;
    })
    .sort((a, b) => a.onDate.localeCompare(b.onDate));
}

// The salary day sets the plan month; with two salaries, the earliest saved.
export function salaryDayOf(incomes: Income[]): number | null {
  const salary = incomes.find((income) => income.isSalary && income.repeat === IncomeRepeat.Monthly && income.day !== null);
  return salary?.day ?? null;
}

// ── Future expenses: setting money aside ──────────────────────────────────

type Reserve = Pick<FutureExpense, 'amountPaise' | 'dueOn' | 'reserveFrom' | 'reservedBeforePaise' | 'doneOn'>;

// The periods of the current saving plan, from `reserveFrom` to the due date.
function reservePeriods(reserve: Reserve, salaryDay: number | null): PlanPeriod[] {
  const first = periodContaining(reserve.reserveFrom, salaryDay);
  const last = periodContaining(reserve.dueOn < reserve.reserveFrom ? reserve.reserveFrom : reserve.dueOn, salaryDay);
  const periods = [first];
  while (periods[periods.length - 1].start < last.start && periods.length < MAX_PERIODS) {
    periods.push(nextPeriod(periods[periods.length - 1], salaryDay));
  }
  return periods;
}

// The equal parts, in whole rupees; the last part takes what is left.
function reserveParts(reserve: Reserve, count: number): number[] {
  const remaining = Math.max(0, reserve.amountPaise - reserve.reservedBeforePaise);
  const base = Math.floor(remaining / count / RUPEE) * RUPEE;
  return Array.from({ length: count }, (_, index) => (index === count - 1 ? remaining - base * (count - 1) : base));
}

function doneLimit(reserve: Reserve, salaryDay: number | null): string | null {
  return reserve.doneOn ? periodContaining(reserve.doneOn, salaryDay).start : null;
}

// What to set aside in `period`.
export function reserveFor(reserve: Reserve, period: PlanPeriod, salaryDay: number | null): number {
  const limit = doneLimit(reserve, salaryDay);
  if (limit !== null && period.start > limit) return 0;
  const periods = reservePeriods(reserve, salaryDay);
  const index = periods.findIndex((candidate) => candidate.start === period.start);
  return index < 0 ? 0 : reserveParts(reserve, periods.length)[index];
}

// Set aside up to and including `period`.
export function reservedThrough(reserve: Reserve, period: PlanPeriod, salaryDay: number | null): number {
  const limit = doneLimit(reserve, salaryDay);
  const periods = reservePeriods(reserve, salaryDay);
  const parts = reserveParts(reserve, periods.length);
  return periods.reduce((sum, candidate, index) => {
    if (candidate.start > period.start || (limit !== null && candidate.start > limit)) return sum;
    return sum + parts[index];
  }, reserve.reservedBeforePaise);
}

// How many plan months the saving plan has left, `period` included.
export function reserveMonthsLeft(reserve: Reserve, period: PlanPeriod, salaryDay: number | null): number {
  return reservePeriods(reserve, salaryDay).filter((candidate) => candidate.start >= period.start).length;
}

// When the user edits the amount or the date, the money set aside before the
// current period stays; the rest is spread again from the current period.
export function replanReserve(old: Reserve, current: PlanPeriod, salaryDay: number | null): Pick<FutureExpense, 'reserveFrom' | 'reservedBeforePaise'> {
  const before = reservedThrough(old, previousPeriod(current, salaryDay), salaryDay);
  return { reserveFrom: current.start, reservedBeforePaise: Math.max(old.reservedBeforePaise, before) };
}

// Spends linked to a future expense in a period that the reserve covers. The
// rest (over its amount) counts as normal spending.
export function coveredSpend(amountPaise: number, linkedBeforePaise: number, linkedInPeriodPaise: number): number {
  return Math.max(0, Math.min(linkedInPeriodPaise, amountPaise - linkedBeforePaise));
}

// ── Summary ───────────────────────────────────────────────────────────────

export interface PeriodTotals {
  incomePaise: number;
  recurringPaise: number;
  reservePaise: number;
  spentPaise: number;
  cardGapPaise: number;
}

export function freeToSpend(totals: PeriodTotals): number {
  return totals.incomePaise - totals.recurringPaise - totals.reservePaise - totals.spentPaise - totals.cardGapPaise;
}

// Rounded to whole rupees, never more than what is free.
export function perDay(freePaise: number, days: number): number {
  if (freePaise <= 0) return 0;
  return Math.floor(freePaise / days / RUPEE) * RUPEE;
}

// The average of the given spends, or null when there is no history yet.
export function usualSpend(spends: number[]): number | null {
  const known = spends.filter((spend) => spend > 0);
  if (known.length === 0) return null;
  return Math.round(known.reduce((sum, spend) => sum + spend, 0) / known.length / RUPEE) * RUPEE;
}

// ── Loans ─────────────────────────────────────────────────────────────────

// The principal still owed after `paid` EMIs, by the standard reducing-balance
// formula. Null when the loan amount or the rate is not saved.
export function outstandingPrincipal(principalPaise: number | null, rateBp: number | null, emiPaise: number, paid: number): number | null {
  if (principalPaise === null || rateBp === null) return null;
  const monthly = rateBp / 10_000 / 12;
  if (monthly === 0) return Math.max(0, principalPaise - emiPaise * paid);
  const growth = (1 + monthly) ** paid;
  return Math.max(0, Math.round(principalPaise * growth - (emiPaise * (growth - 1)) / monthly));
}

// Total interest over the loan: all EMIs minus the loan amount.
export function totalInterest(principalPaise: number | null, emiPaise: number, payments: number | null): number | null {
  if (principalPaise === null || payments === null) return null;
  return Math.max(0, emiPaise * payments - principalPaise);
}
