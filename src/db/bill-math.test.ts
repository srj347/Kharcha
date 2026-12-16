/**
 * @jest-environment node
 */
import { splitBill, type BillLine, type BillSplit } from './bill-math';
import { SplitError } from './split-math';

const ME = null;

function total(split: BillSplit): number {
  return split.mySharePaise + split.shares.reduce((sum, share) => sum + share.sharePaise, 0);
}

// The Karafa bill, 12 Dec 2026: items ₹5,542, tax and round-off ₹277,
// grand total ₹5,819.
const KARAFA: BillLine[] = [
  { amountPaise: 32500, people: [ME] }, // Peppermint Tea
  { amountPaise: 59700, people: [ME, 'asha', 'ravi'] }, // Nyla Water × 3
  { amountPaise: 180000, people: [ME, 'asha', 'ravi', 'kiran'] }, // Sea Salt Crèma Matcha × 4
  { amountPaise: 57500, people: [ME] }, // Grilled Veggie Sandwich
  { amountPaise: 49500, people: ['asha'] }, // Green Pea Hummus With Chicken Toast
  { amountPaise: 42500, people: ['asha'] }, // Matcha Latte
  { amountPaise: 47500, people: ['ravi'] }, // Cilantro Lime Chicken Tacos
  { amountPaise: 57500, people: ['ravi'] }, // Chicken Burger
  { amountPaise: 27500, people: ['kiran'] }, // Peri Peri French Fries
];

describe('splitBill', () => {
  it('splits the Karafa bill by item, with the tax shared equally', () => {
    // Items: me ₹1,549, Asha ₹1,569, Ravi ₹1,699, Kiran ₹725. Tax ₹277 / 4 = ₹69.25 each.
    const split = splitBill(581900, KARAFA);
    expect(split.itemsPaise).toBe(554200);
    expect(split.extrasPaise).toBe(27700);
    expect(split.shares).toEqual([
      { personId: 'asha', sharePaise: 163800 }, // ₹1,638.25 → ₹1,638
      { personId: 'ravi', sharePaise: 176800 }, // ₹1,768.25 → ₹1,768
      { personId: 'kiran', sharePaise: 79400 }, // ₹794.25 → ₹794
    ]);
    expect(split.mySharePaise).toBe(161900); // ₹1,618.25 plus the rounding
    expect(total(split)).toBe(581900);
  });

  it('shares a line equally among its people', () => {
    const split = splitBill(180000, [{ amountPaise: 180000, people: [ME, 'a', 'b', 'c'] }]);
    expect(split.shares.map((share) => share.sharePaise)).toEqual([45000, 45000, 45000]);
    expect(split.mySharePaise).toBe(45000);
  });

  it('gives a line with no people to the user', () => {
    const split = splitBill(50000, [{ amountPaise: 45000, people: [] }]);
    expect(split).toEqual({ itemsPaise: 45000, extrasPaise: 5000, mySharePaise: 50000, shares: [] });
  });

  it('counts a person once when listed twice on a line', () => {
    const split = splitBill(20000, [{ amountPaise: 20000, people: ['a', 'a', ME] }]);
    expect(split.shares).toEqual([{ personId: 'a', sharePaise: 10000 }]);
    expect(split.mySharePaise).toBe(10000);
  });

  it('keeps exact paise when the user had nothing', () => {
    const split = splitBill(31001, [
      { amountPaise: 10000, people: ['a'] },
      { amountPaise: 20001, people: ['b'] },
    ]);
    expect(split.mySharePaise).toBe(0);
    expect(split.shares).toEqual([
      { personId: 'a', sharePaise: 10500 },
      { personId: 'b', sharePaise: 20501 },
    ]);
  });

  it('leaves the tax out for the user when the user had nothing', () => {
    const split = splitBill(11000, [{ amountPaise: 10000, people: ['a'] }]);
    expect(split).toEqual({ itemsPaise: 10000, extrasPaise: 1000, mySharePaise: 0, shares: [{ personId: 'a', sharePaise: 11000 }] });
  });

  it('shares a discount equally', () => {
    const split = splitBill(18000, [
      { amountPaise: 10000, people: [ME] },
      { amountPaise: 10000, people: ['a'] },
    ]);
    expect(split.extrasPaise).toBe(-2000);
    expect(split.mySharePaise).toBe(9000);
    expect(split.shares).toEqual([{ personId: 'a', sharePaise: 9000 }]);
  });

  it('refuses a discount bigger than what someone had', () => {
    expect(() =>
      splitBill(9000, [
        { amountPaise: 10000, people: [ME] },
        { amountPaise: 500, people: ['a'] },
      ]),
    ).toThrow(SplitError);
  });

  it('rounds the others down to whole rupees', () => {
    const split = splitBill(400000, [
      { amountPaise: 200000, people: [ME] },
      { amountPaise: 163875, people: ['a'] },
      { amountPaise: 36125, people: ['b'] },
    ]);
    expect(split.shares.map((share) => share.sharePaise)).toEqual([163800, 36100]); // ₹1,638.75 → ₹1,638
    expect(split.mySharePaise).toBe(200100);
  });

  it('keeps exact paise when rounding would leave the user nothing', () => {
    // ₹0.50 each would become ₹1 each, more than the whole bill leaves.
    const split = splitBill(130, [
      { amountPaise: 30, people: [ME] },
      { amountPaise: 50, people: ['a'] },
      { amountPaise: 50, people: ['b'] },
    ]);
    expect(split.mySharePaise).toBe(30);
    expect(split.shares.map((share) => share.sharePaise)).toEqual([50, 50]);
  });

  it('spreads odd paise one each over the first people', () => {
    const split = splitBill(1000, [{ amountPaise: 1000, people: ['a', 'b', 'c'] }]);
    expect(split.shares.map((share) => share.sharePaise)).toEqual([334, 333, 333]);
  });

  it('always adds up to the total', () => {
    const people = [ME, 'a', 'b', 'c'];
    for (const extras of [-150, 0, 1, 99, 2771, 12345]) {
      for (let seed = 1; seed <= 40; seed += 1) {
        const lines: BillLine[] = Array.from({ length: (seed % 6) + 1 }, (_, index) => ({
          amountPaise: 1000 + ((seed * 7919 + index * 104729) % 90000),
          people: people.filter((_, position) => (seed + index + position) % 3 !== 0),
        }));
        const items = lines.reduce((sum, line) => sum + line.amountPaise, 0);
        const split = splitBill(items + extras, lines);
        expect(total(split)).toBe(items + extras);
        expect(split.mySharePaise).toBeGreaterThanOrEqual(0);
        expect(split.shares.every((share) => share.sharePaise > 0)).toBe(true);
      }
    }
  });

  it('refuses a bill with no items, a bad item or no total', () => {
    expect(() => splitBill(1000, [])).toThrow('Add at least one item.');
    expect(() => splitBill(1000, [{ amountPaise: 0, people: [] }])).toThrow('Give each item an amount.');
    expect(() => splitBill(1000, [{ amountPaise: 10.5, people: [] }])).toThrow('Give each item an amount.');
    expect(() => splitBill(0, [{ amountPaise: 100, people: [] }])).toThrow('The bill needs a total.');
  });
});
