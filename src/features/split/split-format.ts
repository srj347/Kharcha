// Pure helpers for splits: phone numbers, the UPI payment link, and what the
// share card and the WhatsApp message say. No native imports, so unit tests
// run them directly.
import { SplitMode, type CategoryTint } from '@/db/types';
import { itemDetail, itemNames, type PersonBill } from '@/features/bills/bill-format';
import { formatShortDate } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

const INDIA_CODE = '91';
const UPI_NOTE_MAX = 40;

// Digits with the country code, the way WhatsApp links want them. A local
// 10-digit number is taken as Indian. Returns null when it is not a phone
// number.
export function normalizePhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (raw.trim().startsWith('+')) return digits.length >= 10 ? digits : null;
  if (digits.length === 10) return `${INDIA_CODE}${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `${INDIA_CODE}${digits.slice(1)}`;
  if (digits.startsWith('00') && digits.length >= 12) return digits.slice(2);
  return digits.length >= 11 ? digits : null;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

// "Rahul Sharma" → "RS", "amit" → "A".
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts.slice(0, 1);
  return letters.map((part) => part[0]?.toUpperCase() ?? '').join('');
}

const AVATAR_TINTS: CategoryTint[] = ['blue', 'purple', 'teal', 'orange', 'rose', 'amber', 'green', 'slate'];

// The same person always gets the same colour.
export function avatarTint(id: string): CategoryTint {
  let hash = 0;
  for (let index = 0; index < id.length; index += 1) hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  return AVATAR_TINTS[hash % AVATAR_TINTS.length];
}

export interface Payee {
  upiId: string;
  name: string | null; // the account holder's name; null when the user did not save one
}

// A UPI intent link. With an amount, the payer's app fills it in. The note
// keeps only letters, digits and spaces: some UPI apps reject other text.
export function buildUpiLink(payee: Payee, amountPaise: number | null, note: string): string {
  const payeeName = payee.name ?? payee.upiId.split('@')[0];
  const params = [`pa=${payee.upiId}`, `pn=${encodeURIComponent(payeeName)}`];
  if (amountPaise !== null) params.push(`am=${(amountPaise / 100).toFixed(2)}`);
  params.push('cu=INR');
  const shortNote = note
    .replace(/[^A-Za-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, UPI_NOTE_MAX)
    .trim();
  if (shortNote) params.push(`tn=${encodeURIComponent(shortNote)}`);
  return `upi://pay?${params.join('&')}`;
}

// What the share builders need to know about a split expense.
export interface SplitExpense {
  title: string; // the note, else the category name
  amountPaise: number;
  mySharePaise: number;
  mode: SplitMode;
  occurredAt: number;
  byItems?: boolean; // a bill split by who had what
  myBill?: PersonBill; // the user's items, when split by items
}

export interface SplitPart {
  name: string;
  sharePaise: number;
  paid: boolean;
  bill?: PersonBill; // the person's items, when split by items
}

export interface ShareLine {
  label: string;
  detail: string | null;
  amountPaise: number;
  paid: boolean;
}

// One share card and its message. The card stands on its own: WhatsApp can
// drop the text when an image is shared, so the card has every detail.
export interface ShareModel {
  kicker: string; // "Rahul’s share", "Rahul owes you", "Split"
  amountPaise: number; // the big number
  title: string; // "Dinner · 12 Nov"
  summary: string; // "₹1,200 split equally among 3"
  lines: ShareLine[];
  qrAmountPaise: number | null; // null: the QR asks the payer for the amount
  message: string;
}

function headcount(expense: SplitExpense, othersCount: number): number {
  return othersCount + (expense.mySharePaise > 0 ? 1 : 0);
}

function describeSplit(expense: SplitExpense, othersCount: number): string {
  const how = expense.byItems ? 'by items' : expense.mode === SplitMode.Equal ? 'equally' : 'by amount';
  return `${formatINR(expense.amountPaise)} split ${how} among ${headcount(expense, othersCount)}`;
}

function titleOf(expense: SplitExpense, now: number): string {
  return `${expense.title} · ${formatShortDate(expense.occurredAt, now)}`;
}

function payLines(payee: Payee | null, hasAmount: boolean): string[] {
  if (!payee) return [];
  return [
    '',
    payee.name ? `Pay by UPI to *${payee.name}*` : 'Pay by UPI',
    `UPI ID: ${payee.upiId}`,
    hasAmount ? 'Scan the QR in the image. The amount is filled in.' : 'Scan the QR in the image.',
  ];
}

function bullet(line: ShareLine): string {
  const detail = line.detail ? ` (${line.detail})` : '';
  return `• ${line.label}${detail}: ${formatINR(line.amountPaise)}${line.paid ? ' ✓ paid' : ''}`;
}

// A person's items, then their part of the tax and charges.
function billLines(bill: PersonBill): ShareLine[] {
  const items = bill.items.map((item) => ({ label: item.name, detail: itemDetail(item), amountPaise: item.partPaise, paid: false }));
  if (bill.extrasPaise === 0) return items;
  return [...items, { label: bill.extrasLabel, detail: bill.extrasDetail, amountPaise: bill.extrasPaise, paid: false }];
}

// One person's share of one expense.
export function sharePersonInSplit(expense: SplitExpense, parts: SplitPart[], person: SplitPart, payee: Payee | null, now = Date.now()): ShareModel {
  const others = parts.filter((part) => part !== person).map((part) => firstName(part.name));
  if (expense.mySharePaise > 0) others.push('me');
  const among = others.length > 0 ? ` with ${joinNames(others)}` : '';
  const title = titleOf(expense, now);
  return {
    kicker: `${firstName(person.name)}’s share`,
    amountPaise: person.sharePaise,
    title,
    summary: describeSplit(expense, parts.length),
    lines: person.bill ? billLines(person.bill) : [],
    qrAmountPaise: person.sharePaise,
    message: [
      `Hi ${firstName(person.name)},`,
      `Your share for *${expense.title}* (${formatShortDate(expense.occurredAt, now)}) is *${formatINR(person.sharePaise)}*.`,
      ...(person.bill ? ['', 'You had:', ...billLines(person.bill).map(bullet), ''] : []),
      `The bill was ${describeSplit(expense, parts.length)}${among}.`,
      ...payLines(payee, true),
    ].join('\n'),
  };
}

export interface OwedItem {
  expense: SplitExpense;
  sharePaise: number;
  othersCount: number; // people in that split, not counting the user
}

// Everything one person still owes, across expenses.
export function sharePersonTotal(name: string, items: OwedItem[], payee: Payee | null, now = Date.now()): ShareModel {
  const total = items.reduce((sum, item) => sum + item.sharePaise, 0);
  const lines: ShareLine[] = items.map((item) => ({
    label: item.expense.title,
    detail: `${formatShortDate(item.expense.occurredAt, now)}, of ${formatINR(item.expense.amountPaise)}`,
    amountPaise: item.sharePaise,
    paid: false,
  }));
  const count = items.length === 1 ? '1 expense' : `${items.length} expenses`;
  return {
    kicker: `${firstName(name)} owes`,
    amountPaise: total,
    title: count,
    summary: items.length === 1 ? describeSplit(items[0].expense, items[0].othersCount) : `Your share of ${count}`,
    lines,
    qrAmountPaise: total,
    message: [`Hi ${firstName(name)},`, `Your total for ${count} is *${formatINR(total)}*:`, ...lines.map(bullet), ...payLines(payee, true)].join('\n'),
  };
}

// The whole split, for a group chat. The QR has an amount only when every
// unpaid share is the same.
export function shareGroup(expense: SplitExpense, parts: SplitPart[], payee: Payee | null, now = Date.now()): ShareModel {
  const lines: ShareLine[] = parts.map((part) => ({ label: part.name, detail: part.bill ? itemNames(part.bill.items) : null, amountPaise: part.sharePaise, paid: part.paid }));
  if (expense.mySharePaise > 0) lines.push({ label: 'Me', detail: expense.myBill ? itemNames(expense.myBill.items) : null, amountPaise: expense.mySharePaise, paid: true });
  const unpaid = parts.filter((part) => !part.paid).map((part) => part.sharePaise);
  const sameAmount = unpaid.length > 0 && unpaid.every((share) => share === unpaid[0]) ? unpaid[0] : null;
  const title = titleOf(expense, now);
  return {
    kicker: 'Split',
    amountPaise: expense.amountPaise,
    title,
    summary: describeSplit(expense, parts.length),
    lines,
    qrAmountPaise: sameAmount,
    message: [
      `*${expense.title}* · ${formatShortDate(expense.occurredAt, now)}`,
      `${describeSplit(expense, parts.length)}:`,
      ...lines.map((line) => bullet({ ...line, paid: line.label !== 'Me' && line.paid })),
      ...payLines(payee, sameAmount !== null),
    ].join('\n'),
  };
}

// "Amit", "Amit and me", "Amit, Neha and me".
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}
