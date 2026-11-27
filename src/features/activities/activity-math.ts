import type { ActivitySummary } from '@/db/types';
import { dayKey, formatShortDate } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

// "12 expenses · 3 Dec – 7 Dec", "1 expense · 3 Dec", "No expenses yet".
export function describeSummary(summary: Pick<ActivitySummary, 'count' | 'firstAt' | 'lastAt'>, now: number = Date.now()): string {
  if (summary.count === 0 || summary.firstAt === null || summary.lastAt === null) return 'No expenses yet';
  const count = summary.count === 1 ? '1 expense' : `${summary.count} expenses`;
  const first = formatShortDate(summary.firstAt, now);
  const span = dayKey(summary.firstAt) === dayKey(summary.lastAt) ? first : `${first} – ${formatShortDate(summary.lastAt, now)}`;
  return `${count} · ${span}`;
}

export interface BudgetStatus {
  fraction: number; // bar length, 0..1
  over: boolean;
  label: string; // "₹7,600 left of ₹20,000" or "₹2,000 over ₹20,000"
}

export function budgetStatus(totalPaise: number, budgetPaise: number | null): BudgetStatus | null {
  if (budgetPaise === null || budgetPaise <= 0) return null;
  const over = totalPaise > budgetPaise;
  const budget = formatINR(budgetPaise);
  return {
    fraction: Math.min(totalPaise / budgetPaise, 1),
    over,
    label: over ? `${formatINR(totalPaise - budgetPaise)} over ${budget}` : `${formatINR(budgetPaise - totalPaise)} left of ${budget}`,
  };
}
