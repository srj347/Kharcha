import type { TransactionRow } from '@/db/types';
import { dayKey, formatTime } from '@/shared/utils/date';

// "Paid with" is the method's name only; card and account numbers never leave the Keychain.
// "Your share" is what the user spent: less than the amount when it was split.
const HEADER = ['Date', 'Time', 'Amount (INR)', 'Your share (INR)', 'Category', 'Activity', 'Paid with', 'Note', 'Source', 'Heard'];

function escapeCell(value: string): string {
  // Quote cells with commas, quotes or line breaks; neutralise spreadsheet formulas.
  const safe = /^[=+\-@]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function rupees(paise: number): string {
  return (paise / 100).toFixed(2);
}

// Oldest first, one row per expense, ready for Numbers, Excel or Sheets.
export function buildCsv(rows: TransactionRow[]): string {
  const lines = [HEADER.join(',')];
  [...rows]
    .sort((a, b) => a.occurredAt - b.occurredAt)
    .forEach((row) => {
      lines.push(
        [dayKey(row.occurredAt), formatTime(row.occurredAt), rupees(row.amountPaise), rupees(row.mySharePaise ?? row.amountPaise), row.categoryName, row.activityName ?? '', row.paymentMethodLabel ?? '', row.note, row.source, row.rawText ?? '']
          .map(escapeCell)
          .join(','),
      );
    });
  return `${lines.join('\n')}\n`;
}
