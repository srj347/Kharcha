import type { Bill } from '@/db/types';

import { extrasLabel, itemCountLabel, itemDetail, itemNames, personBill } from './bill-format';

// Part of the Karafa bill: the user, Asha and Ravi. Items ₹3,277, extras ₹164.
const bill: Bill = {
  transactionId: 't1',
  photoPath: null,
  extras: [{ label: 'CGST 2.5%', amountPaise: 16400 }],
  items: [
    { id: 'i1', name: 'Peppermint Tea', quantity: 1, amountPaise: 32500, people: [{ personId: null, name: null }] },
    { id: 'i2', name: 'Nyla Water 660 Ml', quantity: 3, amountPaise: 59700, people: [null, 'asha', 'ravi'].map((personId) => ({ personId, name: null })) },
    { id: 'i3', name: 'Sea Salt Crema Matcha', quantity: 4, amountPaise: 180000, people: [null, 'asha', 'ravi'].map((personId) => ({ personId, name: null })) },
    { id: 'i4', name: 'Grilled Veggie Sandwich', quantity: 1, amountPaise: 57500, people: [] },
    { id: 'i5', name: 'Matcha Latte', quantity: 1, amountPaise: 42500, people: [{ personId: 'asha', name: 'Asha' }] },
  ],
};

describe('personBill', () => {
  it('lists the items a person had with their part, and puts the rest of the share in the extras', () => {
    // Asha: water 199 + matcha 600 + latte 425 = ₹1,224; the split saved ₹1,278.
    const asha = personBill(bill, 'asha', 127800);
    expect(asha.items).toEqual([
      { name: 'Nyla Water 660 Ml', quantity: 3, partPaise: 19900, sharedBy: 3 },
      { name: 'Sea Salt Crema Matcha', quantity: 4, partPaise: 60000, sharedBy: 3 },
      { name: 'Matcha Latte', quantity: 1, partPaise: 42500, sharedBy: 1 },
    ]);
    expect(asha.extrasPaise).toBe(5400);
    expect([asha.extrasLabel, asha.extrasDetail]).toEqual(['Tax and charges', 'split equally']);
  });

  it('calls rounding "Rounding", not a discount, on a bill with no extras', () => {
    // ₹100 shared by the user, A and B: A's part is ₹33.33, and A pays ₹33.
    const plain: Bill = {
      transactionId: 't2',
      photoPath: null,
      extras: [],
      items: [{ id: 'i1', name: 'Pizza', quantity: 1, amountPaise: 10000, people: [null, 'a', 'b'].map((personId) => ({ personId, name: null })) }],
    };
    expect(personBill(plain, 'a', 3300)).toMatchObject({ extrasPaise: -33, extrasLabel: 'Rounding', extrasDetail: null });
  });

  it('counts an item with nobody on it as the user’s', () => {
    expect(itemNames(personBill(bill, null, 0).items)).toBe('Peppermint Tea, Nyla Water 660 Ml, Sea Salt Crema Matcha, Grilled Veggie Sandwich');
  });

  it('gives nothing to someone who had no items', () => {
    expect(personBill(bill, 'kiran', 0)).toMatchObject({ items: [], extrasPaise: 0 });
  });
});

describe('labels', () => {
  it('counts items, and leaves out an expense without items', () => {
    expect(itemCountLabel(0)).toBe('');
    expect(itemCountLabel(1)).toBe('1 item');
    expect(itemCountLabel(9)).toBe('9 items');
  });

  it('describes the quantity and who shared a line', () => {
    expect(itemDetail({ name: 'Water', quantity: 3, partPaise: 19900, sharedBy: 3 })).toBe('×3, shared by 3');
    expect(itemDetail({ name: 'Latte', quantity: 1, partPaise: 42500, sharedBy: 1 })).toBeNull();
    expect(extrasLabel(5400)).toBe('Tax and charges');
    expect(extrasLabel(-2000)).toBe('Discount');
    expect(extrasLabel(0)).toBe('Rounding');
  });
});
