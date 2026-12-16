// The bill editor's form, read into a bill. Pure: no database or native
// imports, so unit tests run it directly.

import { splitBill, type BillSplit } from '@/db/bill-math';
import type { BillDraft, BillItemDraft } from '@/db/bills.repo';
import { SplitError } from '@/db/split-math';
import type { BillExtra } from '@/db/types';
import { formatINR, parseAmountInput } from '@/shared/utils/money';

const ROUND_OFF_LABEL = 'Round off';
const MAX_ROUND_OFF_PAISE = 100; // receipts print shortened amounts: up to ₹1 is rounding

export interface ItemRow {
  key: string;
  name: string;
  quantityText: string; // empty means 1
  amountText: string; // the line amount
  people: (string | null)[]; // null is the user; empty is the user's
}

export interface ExtraRow {
  key: string;
  label: string;
  amountText: string;
  negative: boolean; // a discount
}

export interface BillForm {
  items: ItemRow[];
  extras: ExtraRow[];
  totalText: string; // empty: the items and charges are the total
  photoPath: string | null;
}

export type BillOutcome =
  | { ok: true; totalPaise: number; draft: BillDraft; split: BillSplit; roundOffPaise: number }
  | { ok: false; message: string };

function fail(message: string): BillOutcome {
  return { ok: false, message };
}

function isBlank(row: ItemRow): boolean {
  return !row.name.trim() && !row.amountText;
}

// Items and charges that differ from the printed total by ₹1 or less are
// rounding: the difference goes into the round-off line (one is added when
// the bill has none). A bigger difference is an error the user must fix.
export function reconcile(itemsPaise: number, extras: BillExtra[], totalPaise: number): { extras: BillExtra[]; roundOffPaise: number } | { message: string } {
  const sum = itemsPaise + extras.reduce((total, extra) => total + extra.amountPaise, 0);
  const difference = totalPaise - sum;
  if (difference === 0) return { extras, roundOffPaise: 0 };
  if (Math.abs(difference) > MAX_ROUND_OFF_PAISE) {
    return { message: `The items and charges add up to ${formatINR(sum)}, but the bill total is ${formatINR(totalPaise)}.` };
  }
  const index = extras.findIndex((extra) => extra.label.trim().toLowerCase() === ROUND_OFF_LABEL.toLowerCase());
  const next =
    index === -1
      ? [...extras, { label: ROUND_OFF_LABEL, amountPaise: difference }]
      : extras.map((extra, position) => (position === index ? { ...extra, amountPaise: extra.amountPaise + difference } : extra));
  return { extras: next.filter((extra) => extra.amountPaise !== 0), roundOffPaise: difference };
}

export function readBillForm(form: BillForm): BillOutcome {
  const items: BillItemDraft[] = [];
  for (const row of form.items.filter((item) => !isBlank(item))) {
    const name = row.name.trim();
    const amountPaise = parseAmountInput(row.amountText);
    if (!name) return fail('Give each item a name.');
    if (amountPaise === null) return fail(`Enter the amount for ${name}.`);
    const quantity = row.quantityText ? Number(row.quantityText) : 1;
    if (!Number.isInteger(quantity) || quantity <= 0) return fail(`Check the quantity of ${name}.`);
    items.push({ name, quantity, amountPaise, people: row.people });
  }
  if (items.length === 0) return fail('Add the items on the bill.');

  const extras: BillExtra[] = [];
  for (const row of form.extras.filter((extra) => extra.amountText)) {
    const amountPaise = parseAmountInput(row.amountText);
    if (amountPaise === null) return fail(`Check the amount of ${row.label.trim() || 'a charge'}.`);
    extras.push({ label: row.label.trim() || 'Other', amountPaise: row.negative ? -amountPaise : amountPaise });
  }

  const itemsPaise = items.reduce((total, item) => total + item.amountPaise, 0);
  const typedTotal = form.totalText ? parseAmountInput(form.totalText) : null;
  if (form.totalText && typedTotal === null) return fail('Check the bill total.');
  const totalPaise = typedTotal ?? itemsPaise + extras.reduce((total, extra) => total + extra.amountPaise, 0);
  if (totalPaise <= 0) return fail('The discount is more than the bill.');

  const reconciled = reconcile(itemsPaise, extras, totalPaise);
  if ('message' in reconciled) return fail(reconciled.message);
  try {
    const split = splitBill(totalPaise, items);
    return { ok: true, totalPaise, draft: { items, extras: reconciled.extras, photoPath: form.photoPath }, split, roundOffPaise: reconciled.roundOffPaise };
  } catch (error: unknown) {
    return fail(error instanceof SplitError ? error.message : 'Check the bill.');
  }
}

// What a tap on an item does with the chosen person: adds them, or takes
// them off when they are already on it.
export function togglePerson(people: (string | null)[], personId: string | null): (string | null)[] {
  return people.includes(personId) ? people.filter((id) => id !== personId) : [...people, personId];
}

// "Everyone" puts the whole group on an item, or clears it when the whole
// group is already on it.
export function toggleEveryone(people: (string | null)[], everyone: (string | null)[]): (string | null)[] {
  return everyone.every((id) => people.includes(id)) ? [] : everyone;
}

// Keypad-style text for an amount field: digits and one dot, at most two
// decimals.
export function cleanAmount(text: string): string {
  const cleaned = text.replace(/[^\d.]/g, '');
  const [integer, ...rest] = cleaned.split('.');
  if (rest.length === 0) return integer.slice(0, 7);
  return `${integer.slice(0, 7)}.${rest.join('').slice(0, 2)}`;
}
