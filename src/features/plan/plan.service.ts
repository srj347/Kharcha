import { listPaymentMethods } from '@/db/payment-methods.repo';
import {
  cardSpend,
  firstTransactionTime,
  futureSpend,
  listCardBillAmounts,
  listFutureExpenses,
  listIncomes,
  listOccurrences,
  listRecurring,
  unlinkedSpend,
} from '@/db/plan.repo';
import { PaymentKind, type FutureExpense, type Income, type PaymentMethod, type RecurringPayment } from '@/db/types';
import { addDays, dayInMonth, dayKey, fromDayKey, onOrAfter } from '@/shared/utils/date';

import {
  countsInPlan,
  coveredSpend,
  DueState,
  daysLeft,
  dueItems,
  freeToSpend,
  incomeItems,
  indexOccurrences,
  perDay,
  periodContaining,
  periodsFrom,
  previousPeriod,
  reserveFor,
  reserveMonthsLeft,
  reservedThrough,
  salaryDayOf,
  usualSpend,
  type DueItem,
  type IncomeItem,
  type PeriodTotals,
  type PlanPeriod,
} from './plan-math';

// Reads the plan from the database and applies the rules in plan-math.ts.

export const FORECAST_PERIODS = 6;
export const UPCOMING_DAYS = 35;
const USUAL_SPEND_PERIODS = 3;

function startMs(key: string): number {
  return fromDayKey(key).getTime();
}

// ── Card bills ────────────────────────────────────────────────────────────

export interface CardBill {
  method: PaymentMethod;
  statementOn: string;
  dueOn: string;
  loggedPaise: number; // card spends logged in the bill cycle
  typedPaise: number | null; // the real bill amount, when the user typed it
  amountPaise: number;
  gapPaise: number; // typed amount above the logged spends: not counted anywhere else yet
  paid: boolean;
}

function billingCards(): PaymentMethod[] {
  return listPaymentMethods().filter((method) => method.kind === PaymentKind.CreditCard && method.statementDay !== null && method.dueDay !== null);
}

// Bills due from `fromKey` to `toKey`. The cycle of a bill made on day S runs
// from the day after the previous statement to S.
export function cardBillsDue(fromKey: string, toKey: string): CardBill[] {
  const typed = new Map(listCardBillAmounts().map((bill) => [`${bill.methodId}|${bill.dueOn}`, bill.amountPaise]));
  const from = fromDayKey(fromKey);
  const months = (fromDayKey(toKey).getFullYear() - from.getFullYear()) * 12 + fromDayKey(toKey).getMonth() - from.getMonth();
  const bills: CardBill[] = [];
  billingCards().forEach((method) => {
    const statementDay = method.statementDay ?? 1;
    const dueDay = method.dueDay ?? 1;
    for (let offset = -2; offset <= months; offset += 1) {
      const statement = dayInMonth(from.getFullYear(), from.getMonth() + offset, statementDay);
      const dueOn = dayKey(onOrAfter(addDays(statement, 1), dueDay).getTime());
      if (dueOn < fromKey || dueOn >= toKey) continue;
      const previous = dayInMonth(statement.getFullYear(), statement.getMonth() - 1, statementDay);
      const loggedPaise = cardSpend(method.id, addDays(previous, 1).getTime(), addDays(statement, 1).getTime());
      const typedPaise = typed.get(`${method.id}|${dueOn}`) ?? null;
      bills.push({
        method,
        statementOn: dayKey(statement.getTime()),
        dueOn,
        loggedPaise,
        typedPaise,
        amountPaise: typedPaise ?? loggedPaise,
        gapPaise: typedPaise === null ? 0 : Math.max(0, typedPaise - loggedPaise),
        paid: method.billPaidFor === dueOn,
      });
    }
  });
  return bills.sort((a, b) => a.dueOn.localeCompare(b.dueOn));
}

// ── One plan month ────────────────────────────────────────────────────────

export interface ReserveItem {
  future: FutureExpense;
  partPaise: number; // set aside in this period
  savedPaise: number; // set aside up to and including this period
  monthsLeft: number;
  spentPaise: number; // spent on it so far, all time
}

interface PlanData {
  incomes: Income[];
  recurring: RecurringPayment[];
  futures: FutureExpense[];
  salaryDay: number | null;
}

function loadData(): PlanData {
  const incomes = listIncomes();
  return { incomes, recurring: listRecurring(), futures: listFutureExpenses(), salaryDay: salaryDayOf(incomes) };
}

function spentIn(period: PlanPeriod, futures: FutureExpense[]): number {
  const start = startMs(period.start);
  const end = startMs(period.end);
  const futuresSpend = futures.reduce((sum, future) => {
    const inPeriod = futureSpend(future, start, end);
    if (inPeriod === 0) return sum;
    const before = futureSpend(future, 0, start);
    return sum + inPeriod - coveredSpend(future.amountPaise, before, inPeriod);
  }, 0);
  return unlinkedSpend(start, end) + futuresSpend;
}

function dueIn(period: PlanPeriod, recurring: RecurringPayment[], todayKey: string): DueItem[] {
  return dueItems(recurring, indexOccurrences(listOccurrences(period.start, period.end)), period.start, period.end, todayKey);
}

function totalsFor(period: PlanPeriod, data: PlanData, todayKey: string, withSpend: boolean): PeriodTotals {
  return {
    incomePaise: incomeItems(data.incomes, period.start, period.end).reduce((sum, item) => sum + item.income.amountPaise, 0),
    recurringPaise: dueIn(period, data.recurring, todayKey)
      .filter(countsInPlan)
      .reduce((sum, item) => sum + item.amountPaise, 0),
    reservePaise: data.futures.reduce((sum, future) => sum + reserveFor(future, period, data.salaryDay), 0),
    spentPaise: withSpend ? spentIn(period, data.futures) : 0,
    cardGapPaise: cardBillsDue(period.start, period.end).reduce((sum, bill) => sum + bill.gapPaise, 0),
  };
}

// ── Overview ──────────────────────────────────────────────────────────────

export enum TimelineKind {
  Recurring = 'recurring',
  Income = 'income',
  Future = 'future',
  CardBill = 'card',
}

export type TimelineItem =
  | { kind: TimelineKind.Recurring; date: string; due: DueItem }
  | { kind: TimelineKind.Income; date: string; income: IncomeItem }
  | { kind: TimelineKind.Future; date: string; future: FutureExpense; savedPaise: number }
  | { kind: TimelineKind.CardBill; date: string; bill: CardBill };

export interface ForecastMonth {
  period: PlanPeriod;
  incomePaise: number;
  committedPaise: number; // recurring + set aside + card bill gap
  spentPaise: number; // only the current month has spends
  freePaise: number; // income − committed − spent
}

export interface PlanOverview {
  todayKey: string;
  salaryDay: number | null;
  period: PlanPeriod;
  daysLeft: number;
  totals: PeriodTotals;
  freePaise: number;
  perDayPaise: number;
  due: DueItem[]; // this period's recurring payments
  reserves: ReserveItem[]; // open future expenses
  incomes: Income[];
  recurring: RecurringPayment[];
  doneFutures: FutureExpense[];
  timeline: TimelineItem[];
  forecast: ForecastMonth[];
  usualSpendPaise: number | null;
  isEmpty: boolean;
}

function usualSpendBefore(period: PlanPeriod, data: PlanData): number | null {
  const first = firstTransactionTime();
  if (first === null) return null;
  const firstKey = dayKey(first);
  const spends: number[] = [];
  let candidate = previousPeriod(period, data.salaryDay);
  for (let index = 0; index < USUAL_SPEND_PERIODS && candidate.end > firstKey; index += 1) {
    spends.push(spentIn(candidate, data.futures));
    candidate = previousPeriod(candidate, data.salaryDay);
  }
  return usualSpend(spends);
}

function timeline(data: PlanData, todayKey: string, endKey: string): TimelineItem[] {
  const salaryPeriod = periodContaining(todayKey, data.salaryDay);
  const items: TimelineItem[] = [
    // Earlier dates of this plan month stay while they wait for "Mark paid".
    ...dueItems(data.recurring, indexOccurrences(listOccurrences(salaryPeriod.start, endKey)), salaryPeriod.start, endKey, todayKey)
      .filter((due) => due.dueOn >= todayKey || due.state === DueState.Due)
      .map((due) => ({
      kind: TimelineKind.Recurring as const,
      date: due.dueOn,
      due,
    })),
    ...incomeItems(data.incomes, todayKey, endKey).map((income) => ({ kind: TimelineKind.Income as const, date: income.onDate, income })),
    ...data.futures
      .filter((future) => future.doneOn === null && future.dueOn >= todayKey && future.dueOn < endKey)
      .map((future) => ({
        kind: TimelineKind.Future as const,
        date: future.dueOn,
        future,
        savedPaise: reservedThrough(future, salaryPeriod, data.salaryDay),
      })),
    ...cardBillsDue(todayKey, endKey).map((bill) => ({ kind: TimelineKind.CardBill as const, date: bill.dueOn, bill })),
  ];
  return items.sort((a, b) => a.date.localeCompare(b.date));
}

export function loadPlanOverview(now: number): PlanOverview {
  const data = loadData();
  const todayKey = dayKey(now);
  const period = periodContaining(todayKey, data.salaryDay);
  const totals = totalsFor(period, data, todayKey, true);
  const freePaise = freeToSpend(totals);
  const left = daysLeft(todayKey, period);
  const openFutures = data.futures.filter((future) => future.doneOn === null);

  const forecast = periodsFrom(period, FORECAST_PERIODS, data.salaryDay).map((month, index) => {
    const monthTotals = index === 0 ? totals : totalsFor(month, data, todayKey, false);
    const committedPaise = monthTotals.recurringPaise + monthTotals.reservePaise + monthTotals.cardGapPaise;
    return { period: month, incomePaise: monthTotals.incomePaise, committedPaise, spentPaise: monthTotals.spentPaise, freePaise: freeToSpend(monthTotals) };
  });

  return {
    todayKey,
    salaryDay: data.salaryDay,
    period,
    daysLeft: left,
    totals,
    freePaise,
    perDayPaise: perDay(freePaise, left),
    due: dueIn(period, data.recurring, todayKey),
    reserves: openFutures.map((future) => ({
      future,
      partPaise: reserveFor(future, period, data.salaryDay),
      savedPaise: reservedThrough(future, period, data.salaryDay),
      monthsLeft: reserveMonthsLeft(future, period, data.salaryDay),
      spentPaise: futureSpend(future, 0, Number.MAX_SAFE_INTEGER),
    })),
    incomes: data.incomes,
    recurring: data.recurring,
    doneFutures: data.futures.filter((future) => future.doneOn !== null),
    timeline: timeline(data, todayKey, dayKey(addDays(fromDayKey(todayKey), UPCOMING_DAYS).getTime())),
    forecast,
    usualSpendPaise: usualSpendBefore(period, data),
    isEmpty: data.incomes.length === 0 && data.recurring.length === 0 && data.futures.length === 0,
  };
}

// The current plan month, for editors that need it (a new saving plan starts here).
export function currentPeriod(now: number): { period: PlanPeriod; salaryDay: number | null } {
  const salaryDay = salaryDayOf(listIncomes());
  return { period: periodContaining(dayKey(now), salaryDay), salaryDay };
}
