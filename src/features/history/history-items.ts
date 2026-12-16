import type { TransactionRow } from '@/db/types';
import { itemCountLabel } from '@/features/bills/bill-format';
import { dayKey, formatDayLabel, formatTime } from '@/shared/utils/date';

export type HistoryItem =
  | { type: 'header'; key: string; label: string; totalPaise: number }
  | { type: 'row'; key: string; row: TransactionRow; meta: string; first: boolean; last: boolean };

// Rows arrive newest first. Inserts one header per local day, with the full
// day total (from `totals`, which covers rows not loaded yet).
export function buildHistoryItems(rows: TransactionRow[], totals: Record<string, number>, now: number, showActivity = false): HistoryItem[] {
  const items: HistoryItem[] = [];
  let currentDay: string | null = null;

  rows.forEach((row, index) => {
    const day = dayKey(row.occurredAt);
    const first = day !== currentDay;
    if (first) {
      items.push({ type: 'header', key: `h-${day}`, label: formatDayLabel(day, now), totalPaise: totals[day] ?? 0 });
      currentDay = day;
    }
    const next = rows[index + 1];
    const last = !next || dayKey(next.occurredAt) !== day;
    const activity = showActivity && row.activityName ? ` · ${row.activityName}` : '';
    const billItems = row.billItemCount > 0 ? ` · ${itemCountLabel(row.billItemCount)}` : '';
    // Last, so a long name is cut off before the time is.
    const payment = row.paymentMethodLabel ? ` · ${row.paymentMethodLabel}` : '';
    items.push({ type: 'row', key: row.id, row, meta: `${row.categoryName}${billItems}${activity} · ${formatTime(row.occurredAt)}${payment}`, first, last });
  });

  return items;
}

export function uniqueDayKeys(rows: TransactionRow[]): string[] {
  return [...new Set(rows.map((row) => dayKey(row.occurredAt)))];
}
