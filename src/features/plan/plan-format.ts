import type { SFSymbol } from 'expo-symbols';

import { RecurringKind, type CategoryTint, type RecurringPayment } from '@/db/types';
import { addDays, dayKey, fromDayKey } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

import { daysBetween } from './plan-math';

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const KIND_LABELS: Record<RecurringKind, string> = {
  [RecurringKind.Loan]: 'Loan EMI',
  [RecurringKind.Rent]: 'Rent',
  [RecurringKind.Bill]: 'Bill',
  [RecurringKind.Subscription]: 'Subscription',
  [RecurringKind.Insurance]: 'Insurance',
  [RecurringKind.Investment]: 'Investment',
  [RecurringKind.Other]: 'Other',
};

interface KindStyle {
  icon: SFSymbol;
  tint: CategoryTint;
  category: string; // default category name
  autoLog: boolean;
}

// An investment (SIP) is money kept, not spent: by default it counts in the
// plan but does not become an expense.
export const KIND_STYLES: Record<RecurringKind, KindStyle> = {
  [RecurringKind.Loan]: { icon: 'building.columns', tint: 'blue', category: 'Bills', autoLog: true },
  [RecurringKind.Rent]: { icon: 'house', tint: 'amber', category: 'Bills', autoLog: true },
  [RecurringKind.Bill]: { icon: 'bolt', tint: 'orange', category: 'Bills', autoLog: true },
  [RecurringKind.Subscription]: { icon: 'play.rectangle', tint: 'purple', category: 'Fun', autoLog: true },
  [RecurringKind.Insurance]: { icon: 'shield', tint: 'teal', category: 'Health', autoLog: true },
  [RecurringKind.Investment]: { icon: 'chart.line.uptrend.xyaxis', tint: 'green', category: 'Other', autoLog: false },
  [RecurringKind.Other]: { icon: 'repeat', tint: 'slate', category: 'Other', autoLog: true },
};

export const KIND_ORDER: RecurringKind[] = [
  RecurringKind.Loan,
  RecurringKind.Rent,
  RecurringKind.Bill,
  RecurringKind.Subscription,
  RecurringKind.Insurance,
  RecurringKind.Investment,
  RecurringKind.Other,
];

export interface RecurringTemplate {
  name: string;
  kind: RecurringKind;
  icon: SFSymbol;
  everyMonths: number;
  amountVaries: boolean;
}

export const RECURRING_TEMPLATES: RecurringTemplate[] = [
  { name: 'Home Loan EMI', kind: RecurringKind.Loan, icon: 'house', everyMonths: 1, amountVaries: false },
  { name: 'Car Loan EMI', kind: RecurringKind.Loan, icon: 'car', everyMonths: 1, amountVaries: false },
  { name: 'Personal Loan EMI', kind: RecurringKind.Loan, icon: 'banknote', everyMonths: 1, amountVaries: false },
  { name: 'Rent', kind: RecurringKind.Rent, icon: 'house', everyMonths: 1, amountVaries: false },
  { name: 'Electricity', kind: RecurringKind.Bill, icon: 'bolt', everyMonths: 1, amountVaries: true },
  { name: 'Mobile', kind: RecurringKind.Bill, icon: 'iphone', everyMonths: 1, amountVaries: false },
  { name: 'Internet', kind: RecurringKind.Bill, icon: 'wifi', everyMonths: 1, amountVaries: false },
  { name: 'Netflix', kind: RecurringKind.Subscription, icon: 'play.rectangle', everyMonths: 1, amountVaries: false },
  { name: 'SIP', kind: RecurringKind.Investment, icon: 'chart.line.uptrend.xyaxis', everyMonths: 1, amountVaries: false },
  { name: 'Health Insurance', kind: RecurringKind.Insurance, icon: 'shield', everyMonths: 12, amountVaries: false },
];

export interface FutureTemplate {
  name: string;
  icon: SFSymbol;
  tint: CategoryTint;
  category: string;
}

export const FUTURE_TEMPLATES: FutureTemplate[] = [
  { name: 'Trip', icon: 'airplane', tint: 'teal', category: 'Travel' },
  { name: 'School Fees', icon: 'graduationcap', tint: 'blue', category: 'Other' },
  { name: 'Shopping', icon: 'bag', tint: 'rose', category: 'Shopping' },
  { name: 'New Phone', icon: 'iphone', tint: 'slate', category: 'Shopping' },
  { name: 'Wedding', icon: 'gift', tint: 'purple', category: 'Other' },
  { name: 'Car Service', icon: 'wrench.and.screwdriver', tint: 'orange', category: 'Travel' },
];

export const EVERY_OPTIONS: { months: number; label: string }[] = [
  { months: 1, label: 'Monthly' },
  { months: 3, label: 'Quarterly' },
  { months: 6, label: 'Half-yearly' },
  { months: 12, label: 'Yearly' },
];

export const REMIND_OPTIONS: { days: number | null; label: string }[] = [
  { days: null, label: 'Off' },
  { days: 0, label: 'On the day' },
  { days: 1, label: '1 day before' },
  { days: 2, label: '2 days before' },
  { days: 3, label: '3 days before' },
  { days: 7, label: '1 week before' },
];

export function ordinal(day: number): string {
  const tens = day % 100;
  if (tens >= 11 && tens <= 13) return `${day}th`;
  return `${day}${['th', 'st', 'nd', 'rd'][day % 10] ?? 'th'}`;
}

// "5th of every month", "every 3 months on the 10th", "every year on 15 Mar"
export function repeatLabel(recurring: Pick<RecurringPayment, 'everyMonths' | 'firstDue'>): string {
  const first = fromDayKey(recurring.firstDue);
  const day = ordinal(first.getDate());
  if (recurring.everyMonths === 1) return `${day} of every month`;
  if (recurring.everyMonths === 12) return `every year on ${first.getDate()} ${SHORT_MONTHS[first.getMonth()]}`;
  return `every ${recurring.everyMonths} months on the ${day}`;
}

// "5 Dec", with the year when it is not the current one.
export function shortDay(key: string, todayKey: string): string {
  const date = fromDayKey(key);
  const base = `${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}`;
  return key.slice(0, 4) === todayKey.slice(0, 4) ? base : `${base} ${date.getFullYear()}`;
}

// "Mar 2043"
export function monthYear(key: string): string {
  const date = fromDayKey(key);
  return `${SHORT_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function monthShort(key: string): string {
  return SHORT_MONTHS[fromDayKey(key).getMonth()];
}

// "Today", "Tomorrow", "In 5 days", "3 days ago"
export function relativeDay(key: string, todayKey: string): string {
  const days = daysBetween(todayKey, key);
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days === -1) return 'Yesterday';
  return days > 0 ? `In ${days} days` : `${-days} days ago`;
}

// "28 Nov – 27 Dec": the last day is the day before the next period.
export function periodLabel(start: string, end: string, todayKey: string): string {
  const lastKey = dayKey(addDays(fromDayKey(end), -1).getTime());
  return `${shortDay(start, todayKey)} – ${shortDay(lastKey, todayKey)}`;
}

// "₹18.4k", "₹1.2L": for small chart labels only.
export function compactINR(paise: number): string {
  const rupees = Math.round(paise / 100);
  const sign = rupees < 0 ? '−' : '';
  const value = Math.abs(rupees);
  if (value >= 1_00_000) return `${sign}₹${(value / 1_00_000).toFixed(value >= 10_00_000 ? 0 : 1).replace(/\.0$/, '')}L`;
  if (value >= 1_000) return `${sign}₹${(value / 1_000).toFixed(value >= 10_000 ? 0 : 1).replace(/\.0$/, '')}k`;
  return `${sign}₹${value}`;
}

// Interest rate in basis points → "8.5%"; input text → basis points.
export function rateLabel(rateBp: number): string {
  return `${(rateBp / 100).toFixed(2).replace(/\.?0+$/, '')}%`;
}

export function parseRate(text: string): number | null {
  if (!/^\d{1,3}(\.\d{0,2})?$/.test(text)) return null;
  const bp = Math.round(Number(text) * 100);
  return bp <= 10_000 ? bp : null;
}

// The text for "Share on WhatsApp". The full number only when unlocked.
export function buildRecurringShareText(recurring: RecurringPayment, accountNumber: string | null, accountLabel: string | null): string {
  const isLoan = recurring.kind === RecurringKind.Loan;
  const lines = [recurring.name];
  if (recurring.provider) lines.push(`${isLoan ? 'Lender' : 'Provider'}: ${recurring.provider}`);
  if (accountNumber) lines.push(`${isLoan ? 'Loan number' : 'Account number'}: ${accountNumber}`);
  lines.push(`${isLoan ? 'EMI' : 'Amount'}: ${recurring.amountVaries ? 'about ' : ''}${formatINR(recurring.amountPaise)}, ${repeatLabel(recurring)}`);
  if (accountLabel) lines.push(`Paid from: ${accountLabel}`);
  if (recurring.principalPaise) lines.push(`Loan amount: ${formatINR(recurring.principalPaise)}`);
  if (recurring.rateBp !== null) lines.push(`Interest rate: ${rateLabel(recurring.rateBp)}`);
  if (recurring.paymentsCount) lines.push(`Tenure: ${recurring.paymentsCount} payments`);
  if (recurring.supportPhone) lines.push(`Customer care: ${recurring.supportPhone}`);
  if (recurring.supportEmail) lines.push(`Email: ${recurring.supportEmail}`);
  if (recurring.note) lines.push(`Note: ${recurring.note}`);
  return lines.join('\n');
}
