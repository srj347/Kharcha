// What a bill says about each person: the items they had and their part of
// the tax and charges. Pure: no database or native imports, so unit tests
// run it directly.

import { linePartsByPerson } from '@/db/bill-math';
import type { Bill } from '@/db/types';

export interface PersonItem {
  name: string;
  quantity: number;
  partPaise: number; // this person's part of the line
  sharedBy: number;
}

export interface PersonBill {
  items: PersonItem[];
  extrasPaise: number; // the rest of the share: tax, charges, discount and rounding
  extrasLabel: string;
  extrasDetail: string | null;
}

// "9 items", "1 item", or '' when the expense has no items.
export function itemCountLabel(count: number): string {
  if (count <= 0) return '';
  return count === 1 ? '1 item' : `${count} items`;
}

// One person's items (null is the user). The share is what the split
// saved, so the items and the extras add up to it, with the rounding
// included.
export function personBill(bill: Bill, personId: string | null, sharePaise: number): PersonBill {
  const lines = bill.items.map((item) => ({ amountPaise: item.amountPaise, people: item.people.map((person) => person.personId) }));
  const parts = linePartsByPerson(lines).get(personId) ?? [];
  const items = parts.map((part) => {
    const item = bill.items[part.line];
    return { name: item.name, quantity: item.quantity, partPaise: part.partPaise, sharedBy: part.sharedBy };
  });
  const billExtrasPaise = bill.extras.reduce((sum, extra) => sum + extra.amountPaise, 0);
  return {
    items,
    extrasPaise: sharePaise - items.reduce((sum, item) => sum + item.partPaise, 0),
    extrasLabel: extrasLabel(billExtrasPaise),
    extrasDetail: billExtrasPaise === 0 ? null : 'split equally',
  };
}

// "Matcha Latte, Chicken Burger".
export function itemNames(items: PersonItem[]): string {
  return items.map((item) => item.name).join(', ');
}

// "×3, shared by 3", or null for one item had alone.
export function itemDetail(item: PersonItem): string | null {
  const parts = [item.quantity > 1 ? `×${item.quantity}` : '', item.sharedBy > 1 ? `shared by ${item.sharedBy}` : ''].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : null;
}

// The label comes from the bill's own extras, not from one person's
// remainder: others pay whole rupees, so rounding alone can make a
// remainder negative on a bill with no discount.
export function extrasLabel(billExtrasPaise: number): string {
  if (billExtrasPaise === 0) return 'Rounding';
  return billExtrasPaise < 0 ? 'Discount' : 'Tax and charges';
}
