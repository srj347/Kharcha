import { reconcile } from './bill-form';
import karafa from './fixtures/karafa-receipt.json';
import { groupLines, parseReceipt, type TextBox } from './receipt-parser';

// 16 Dec 2026, after the Karafa bill.
const NOW = new Date(2026, 11, 16, 12).getTime();

// A printed line as Vision may return it: one box, or several boxes on the
// same height.
function row(y: number, ...parts: [text: string, x: number][]): TextBox[] {
  return parts.map(([text, x]) => ({ text, x, y, width: 0.1, height: 0.015 }));
}

describe('parseReceipt: the Karafa bill (real Vision output)', () => {
  const bill = parseReceipt(karafa, NOW);

  it('reads the nine items, with long names joined and modifiers left out', () => {
    expect(bill.items).toEqual([
      { name: 'Peppermint Tea', quantity: 1, amountPaise: 32500 },
      { name: 'Nyla Water 660 MI', quantity: 3, amountPaise: 59700 },
      { name: 'Sea Salt Crema Matcha', quantity: 4, amountPaise: 180000 },
      { name: 'Grilled Veggie Sandwich', quantity: 1, amountPaise: 57500 },
      { name: 'Green Pea Hummus With Chicken Toast', quantity: 1, amountPaise: 49500 },
      { name: 'Matcha Latte', quantity: 1, amountPaise: 42500 },
      { name: 'Cilantro Lime Chicken Tacos', quantity: 1, amountPaise: 47500 },
      { name: 'Chicken Burger', quantity: 1, amountPaise: 57500 },
      { name: 'Peri Peri French Fries', quantity: 1, amountPaise: 27500 },
    ]);
  });

  it('reads the taxes, the round-off, the total, the merchant and the date', () => {
    expect(bill.extras).toEqual([
      { label: 'CGST 2.5%', amountPaise: 13850 },
      { label: 'SGST 2.5%', amountPaise: 13850 },
      { label: 'Round off', amountPaise: -10 },
    ]);
    expect(bill.totalPaise).toBe(581900);
    expect(bill.merchant).toBe('Karaffa');
    expect(bill.dayKey).toBe('2026-12-05');
  });

  it('adds up once the bill editor puts the printed rounding in the round-off line', () => {
    const itemsPaise = bill.items.reduce((total, item) => total + item.amountPaise, 0);
    expect(itemsPaise).toBe(554200);
    const result = reconcile(itemsPaise, bill.extras, bill.totalPaise ?? 0);
    expect('extras' in result).toBe(true);
  });
});

describe('groupLines', () => {
  it('puts boxes of one printed line together, left to right', () => {
    const boxes = [...row(0.3, ['1 325.00 325.0', 0.55]), ...row(0.302, ['Peppermint Tea', 0.3]), ...row(0.33, ['Nyla Water', 0.3])];
    expect(groupLines(boxes).map((line) => line.text)).toEqual(['Peppermint Tea 1 325.00 325.0', 'Nyla Water']);
  });
});

describe('parseReceipt: other layouts', () => {
  it('reads "price qty amount" columns and amounts with commas', () => {
    const bill = parseReceipt(
      [
        ...row(0.1, ['CAFE ONE', 0.3]),
        ...row(0.2, ['Item Rate Qty Amount', 0.1]),
        ...row(0.25, ['Thali', 0.1], ['1,250.00 2 2,500.00', 0.5]),
        ...row(0.3, ['Sub Total', 0.1], ['2,500.00', 0.5]),
        ...row(0.35, ['Grand Total', 0.1], ['Rs.2,500.00', 0.5]),
      ],
      NOW,
    );
    expect(bill.merchant).toBe('Cafe One');
    expect(bill.items).toEqual([{ name: 'Thali', quantity: 2, amountPaise: 250000 }]);
    expect(bill.totalPaise).toBe(250000);
  });

  it('makes a discount negative and takes an amount printed on the next line', () => {
    const bill = parseReceipt(
      [
        ...row(0.2, ['Item Qty Amount', 0.1]),
        ...row(0.25, ['Pizza', 0.1], ['1 500.00', 0.5]),
        ...row(0.3, ['Sub Total', 0.1], ['500.00', 0.5]),
        ...row(0.35, ['Discount 10%', 0.1], ['50.00', 0.5]),
        ...row(0.4, ['Service Charge', 0.1]),
        ...row(0.43, ['22.50', 0.5]),
        ...row(0.5, ['Net Amount', 0.1], ['472.50', 0.5]),
        ...row(0.55, ['Cash', 0.1], ['500.00', 0.5]),
      ],
      NOW,
    );
    expect(bill.items).toEqual([{ name: 'Pizza', quantity: 1, amountPaise: 50000 }]);
    expect(bill.extras).toEqual([
      { label: 'Discount 10%', amountPaise: -5000 },
      { label: 'Service Charge', amountPaise: 2250 },
    ]);
    expect(bill.totalPaise).toBe(47250);
  });

  it('takes a name printed above its numbers', () => {
    const bill = parseReceipt(
      [
        ...row(0.2, ['Description Qty Price Amount', 0.1]),
        ...row(0.25, ['Paneer Butter Masala With', 0.1]),
        ...row(0.28, ['Butter Naan', 0.1], ['2 300.00 600.00', 0.5]),
        ...row(0.35, ['Total', 0.1], ['600.00', 0.5]),
      ],
      NOW,
    );
    expect(bill.items).toEqual([{ name: 'Paneer Butter Masala With Butter Naan', quantity: 2, amountPaise: 60000 }]);
  });

  it('leaves out a printed date in the future (read wrong) and lines that are not items', () => {
    const bill = parseReceipt(
      [
        ...row(0.05, ['Date: 25/12/26', 0.1]),
        ...row(0.1, ['Ph 9876543210', 0.1]),
        ...row(0.2, ['Item Qty Amount', 0.1]),
        ...row(0.25, ['Coffee', 0.1], ['2 360.00', 0.5]),
        ...row(0.3, ['Total', 0.1], ['360.00', 0.5]),
      ],
      NOW,
    );
    expect(bill.dayKey).toBeNull();
    expect(bill.items).toEqual([{ name: 'Coffee', quantity: 2, amountPaise: 36000 }]);
  });

  it('gives an empty bill when the photo has no receipt text', () => {
    expect(parseReceipt([...row(0.5, ['Hello', 0.1])], NOW)).toEqual({ merchant: 'Hello', items: [], extras: [], totalPaise: null, dayKey: null });
  });
});
