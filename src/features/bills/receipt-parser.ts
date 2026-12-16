// Reads a printed bill from the text boxes that Apple Vision finds in a
// photo. Pure: no native imports, so unit tests run it directly.
//
// Receipts check themselves, so rules work better here than a language
// model: on an item row quantity × price = amount, and the items and charges
// add up to the grand total (the bill editor checks that sum).

import type { BillExtra } from '@/db/types';

// One piece of text and where it is, as fractions of the photo (0 to 1,
// from the top left).
export interface TextBox {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ReceiptLine {
  text: string;
  x: number; // the left edge of the line
  height: number; // the tallest box on the line
}

export interface ScannedItem {
  name: string;
  quantity: number;
  amountPaise: number; // the line amount
}

export interface ScannedBill {
  merchant: string;
  items: ScannedItem[];
  extras: BillExtra[];
  totalPaise: number | null; // the printed grand total
  dayKey: string | null; // YYYY-MM-DD, when a date is printed
}

const SAME_LINE_OVERLAP = 0.5; // of the smaller box's height
const INDENT = 0.015; // a line this far right of its item is a modifier ("Regular Milk, Iced")
const MAX_QUANTITY = 99;

// Vision returns boxes column by column: all the names, then all the
// numbers. Boxes that share most of their height are on one printed line.
export function groupLines(boxes: TextBox[]): ReceiptLine[] {
  const sorted = boxes.filter((box) => box.text.trim()).sort((a, b) => a.y + a.height / 2 - (b.y + b.height / 2));
  const lines: { top: number; bottom: number; boxes: TextBox[] }[] = [];
  for (const box of sorted) {
    const line = lines.find((candidate) => {
      const overlap = Math.min(candidate.bottom, box.y + box.height) - Math.max(candidate.top, box.y);
      return overlap >= SAME_LINE_OVERLAP * Math.min(candidate.bottom - candidate.top, box.height);
    });
    if (line) line.boxes.push(box);
    else lines.push({ top: box.y, bottom: box.y + box.height, boxes: [box] });
  }
  return lines.map((line) => {
    const row = [...line.boxes].sort((a, b) => a.x - b.x);
    return {
      text: row.map((box) => box.text.trim()).join(' '),
      x: row[0].x,
      height: Math.max(...row.map((box) => box.height)),
    };
  });
}

const CURRENCY = /^(?:rs\.?|inr|[₹·*:$])+/i;
const NUMBER = /^-?\d[\d,]*(?:\.\d+)?$/;
// A price with two decimals printed against the amount: "450.001800.0".
const JOINED = /^(\d[\d,]*\.\d{2})(\d[\d,]*\.\d{1,2})$/;

function toNumber(token: string): number {
  return Number(token.replace(/,/g, ''));
}

function isWhole(token: string): boolean {
  return !token.includes('.');
}

function toPaise(value: number): number {
  return Math.round(value * 100);
}

// The numbers at the end of a line, and the text before them.
function splitNumbers(text: string): { label: string; numbers: string[] } {
  const tokens = text.split(/\s+/).filter(Boolean);
  const numbers: string[] = [];
  while (tokens.length > 0) {
    const token = tokens[tokens.length - 1].replace(CURRENCY, '');
    const joined = JOINED.exec(token);
    if (joined) numbers.unshift(joined[1], joined[2]);
    else if (NUMBER.test(token)) numbers.unshift(token);
    else break;
    tokens.pop();
  }
  return { label: tokens.join(' '), numbers };
}

// The quantity and line amount from the numbers of an item row:
// "qty price amount", "price qty amount", "qty amount" or "amount".
function readItemNumbers(numbers: string[]): { quantity: number; amountPaise: number } | null {
  const last = numbers.slice(-3);
  const amount = toNumber(last[last.length - 1] ?? '');
  if (!(amount > 0)) return null;
  const amountPaise = toPaise(amount);
  const fits = (quantity: string, price: string) =>
    isWhole(quantity) && toNumber(quantity) >= 1 && toNumber(quantity) <= MAX_QUANTITY && Math.abs(toPaise(toNumber(quantity) * toNumber(price)) - amountPaise) <= toNumber(quantity);
  if (last.length === 3) {
    const [first, second] = last;
    if (fits(first, second)) return { quantity: toNumber(first), amountPaise };
    if (fits(second, first)) return { quantity: toNumber(second), amountPaise };
  }
  if (last.length >= 2) {
    const quantity = last[last.length - 2];
    if (isWhole(quantity) && toNumber(quantity) >= 1 && toNumber(quantity) <= MAX_QUANTITY) return { quantity: toNumber(quantity), amountPaise };
  }
  return { quantity: 1, amountPaise };
}

function cleanName(text: string): string {
  return text
    .replace(/^\d{1,2}[.)]\s+/, '') // a serial number
    .replace(/[\s:.-]+$/, '')
    .trim();
}

// "CGST2.5 2.5%" → "CGST 2.5%".
function cleanLabel(text: string): string {
  return text
    .replace(/^([A-Za-z]+)\d+(?:\.\d+)?(?=\s|$)/, '$1')
    .replace(/[\s:-]+$/, '')
    .trim();
}

function titleCase(text: string): string {
  if (text !== text.toUpperCase()) return text;
  return text.toLowerCase().replace(/\b[a-z]/g, (letter) => letter.toUpperCase());
}

const HEADER_NAME = /\b(item|items|description|particulars)\b/i;
const HEADER_NUMBER = /\b(qty|quantity|amount|amt|amour|rate|price)\b/i;
const ITEMS_END = /\b(sub\s*total|total|net\s*amount|amount\s*payable)\b/i;
const GRAND_TOTAL = /(grand\s*total|net\s*(amount|payable)|amount\s*payable|bill\s*amount|total\s*amount|to\s*pay|total\s*payable)/i;
const NOT_AN_EXTRA = /\b(total|qty|items?|cash|card|upi|change|paid|tender)\b/i;
const DISCOUNT = /\b(discount|disc|less|offer|coupon)\b/i;
const NOT_A_MERCHANT = /^(duplicate|original|tax\s*invoice|invoice|bill|receipt|cash\s*memo|estimate|kot)$/i;
const DATE = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/;

function readDate(lines: ReceiptLine[], now: number): string | null {
  for (const line of lines) {
    const match = DATE.exec(line.text);
    if (!match) continue;
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = match[3].length === 2 ? 2000 + Number(match[3]) : Number(match[3]);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) continue; // not a real day
    if (date.getTime() > now) continue; // Indian bills print DD/MM: a future day means it was read wrong
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return null;
}

function readMerchant(lines: ReceiptLine[]): string {
  const candidates = lines.filter(
    (line) => /[a-z]{3}/i.test(line.text) && !NOT_A_MERCHANT.test(line.text.trim()) && !/\d{3}/.test(line.text) && !line.text.includes(':'),
  );
  const tallest = candidates.reduce<ReceiptLine | null>((best, line) => (!best || line.height > best.height ? line : best), null);
  return tallest ? titleCase(tallest.text.trim()) : '';
}

// The items, between the column header ("Item Qty Price Amount") and the
// first total line. A line with no numbers continues the name above it, or
// is a modifier of it when it is indented.
function readItems(lines: ReceiptLine[]): ScannedItem[] {
  const items: (ScannedItem & { x: number })[] = [];
  let pendingName: string[] = [];
  let pendingX = 0;
  for (const line of lines) {
    const { label, numbers } = splitNumbers(line.text);
    const name = cleanName(label);
    if (numbers.length === 0) {
      if (!/[a-z]/i.test(name)) continue;
      const previous = items.at(-1);
      if (pendingName.length === 0 && previous) {
        if (line.x > previous.x + INDENT) continue; // a modifier
        previous.name = `${previous.name} ${name}`;
      } else {
        if (pendingName.length === 0) pendingX = line.x;
        pendingName.push(name);
      }
      continue;
    }
    const read = readItemNumbers(numbers);
    // The numbers can sit on the last line of a long name.
    const fullName = [...pendingName, name].filter(Boolean).join(' ');
    if (!read || !/[a-z]/i.test(fullName)) continue;
    items.push({ name: fullName, ...read, x: pendingName.length > 0 ? pendingX : line.x });
    pendingName = [];
  }
  return items.map(({ name, quantity, amountPaise }) => ({ name, quantity, amountPaise }));
}

// Tax, charges, discount and round-off: lines with a label and an amount
// after the items, up to the grand total. A label alone on its line takes
// the amount on the next line ("Round off" / "-0.1").
function readExtras(lines: ReceiptLine[]): BillExtra[] {
  const extras: BillExtra[] = [];
  let pendingLabel = '';
  for (const line of lines) {
    const { label, numbers } = splitNumbers(line.text.replace(/\d+(?:\.\d+)?\s*%/g, (percent) => percent.replace(/\s+/g, '')));
    const text = cleanLabel(label || pendingLabel);
    if (numbers.length === 0) {
      pendingLabel = /[a-z]/i.test(label) && !NOT_AN_EXTRA.test(label) ? label : '';
      continue;
    }
    pendingLabel = '';
    if (!/[a-z]/i.test(text) || NOT_AN_EXTRA.test(text)) continue;
    const value = toNumber(numbers[numbers.length - 1]);
    if (value === 0 || Number.isNaN(value)) continue;
    const amountPaise = DISCOUNT.test(text) ? -Math.abs(toPaise(value)) : toPaise(value);
    extras.push({ label: text, amountPaise });
  }
  return extras;
}

export function parseReceipt(boxes: TextBox[], now: number = Date.now()): ScannedBill {
  const lines = groupLines(boxes);
  const end = lines.findIndex((line) => ITEMS_END.test(line.text));
  const itemsEnd = end === -1 ? lines.length : end;
  const header = lines.slice(0, itemsEnd).findLastIndex((line) => HEADER_NAME.test(line.text) && HEADER_NUMBER.test(line.text));
  const itemsStart = header === -1 ? 0 : header + 1;

  const totalIndex = lines.findIndex((line, index) => index >= itemsEnd && GRAND_TOTAL.test(line.text) && splitNumbers(line.text).numbers.length > 0);
  const totalNumbers = totalIndex === -1 ? [] : splitNumbers(lines[totalIndex].text).numbers;
  const total = toNumber(totalNumbers[totalNumbers.length - 1] ?? '');

  return {
    merchant: readMerchant(lines.slice(0, header === -1 ? Math.min(lines.length, 5) : header)),
    items: readItems(lines.slice(itemsStart, itemsEnd)),
    extras: readExtras(lines.slice(itemsEnd, totalIndex === -1 ? lines.length : totalIndex)),
    totalPaise: total > 0 ? toPaise(total) : null,
    dayKey: readDate(lines.slice(0, itemsStart), now),
  };
}
