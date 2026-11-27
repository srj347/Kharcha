import type { DaySpend } from '@/db/transactions.repo';
import { addDays, dayKey, startOfDay } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

// The text of the nightly "what you logged today" notification. Pure, so the
// tests cover every case; the scheduler feeds it the day's expenses.

export const SUMMARY_DAYS = 7; // with up to 50 plan reminders, under iOS's 64
const TOP_ITEMS = 3;
const MAX_LABEL = 18;

export const HISTORY_URL = '/history';
export const ADD_URL = '/';

export interface SummaryContent {
  title: string;
  body: string;
  url: string; // where a tap goes
}

export interface ScheduledSummary extends SummaryContent {
  id: string;
  at: number;
}

export const EMPTY_DAY: SummaryContent = {
  title: 'Nothing logged today',
  body: 'Spent anything? Tap and say it.',
  url: ADD_URL,
};

function shorten(label: string): string {
  return label.length > MAX_LABEL ? `${label.slice(0, MAX_LABEL - 1).trimEnd()}…` : label;
}

// A planned payment (EMI, rent) counts in the total but is not listed while
// there is a day-to-day spend to show: the list is there to jog the memory.
function itemsToList(spends: DaySpend[]): DaySpend[] {
  const paid = spends.filter((spend) => spend.spendPaise > 0);
  const everyday = paid.filter((spend) => !spend.planned);
  return (everyday.length > 0 ? everyday : paid).slice(0, TOP_ITEMS);
}

export function buildDailySummary(spends: DaySpend[]): SummaryContent {
  if (spends.length === 0) return EMPTY_DAY;
  const total = spends.reduce((sum, spend) => sum + spend.spendPaise, 0);
  const count = spends.length === 1 ? '1 expense' : `${spends.length} expenses`;
  const listed = itemsToList(spends);
  const more = spends.length - listed.length;
  const items = listed.map((spend) => `${shorten(spend.label)} ${formatINR(spend.spendPaise)}`).join(' · ');
  const list = more > 0 ? `${items} +${more} more`.trim() : items;
  return {
    title: `Today · ${formatINR(total)} · ${count}`,
    body: list ? `${list}. Missed one? Tap to check.` : 'Missed one? Tap to check.',
    url: HISTORY_URL,
  };
}

export function summaryId(key: string): string {
  return `daily.${key}`;
}

// One notification for each of the next days at the chosen time. Only today's
// expenses are known; later days get the empty-day text, which the app
// replaces on that day when it opens or an expense is saved.
export function planSummaries(now: number, minutes: number, today: SummaryContent): ScheduledSummary[] {
  const start = startOfDay(now);
  return Array.from({ length: SUMMARY_DAYS }, (_, index) => {
    const date = addDays(start, index);
    date.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
    const key = dayKey(date.getTime());
    return { id: summaryId(key), at: date.getTime(), ...(index === 0 ? today : EMPTY_DAY) };
  }).filter((summary) => summary.at > now);
}
