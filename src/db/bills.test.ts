/**
 * @jest-environment node
 */
import { monthKey } from '@/shared/utils/date';

import { addBill, getBill, listBillPhotoPaths, saveBill, type BillDraft, type BillItemDraft } from './bills.repo';
import { listCategories } from './categories.repo';
import { SplitError } from './split-math';
import { findOrCreatePerson, getSplitShares, listPersonBalances, removeSplit, saveSplit, setSharePaid } from './splits.repo';
import { openMemoryDatabase } from './testing/memory-db';
import { addTransaction, deleteTransaction, getTransaction, listTransactions, monthTotals, updateTransaction } from './transactions.repo';
import { SplitMode, TransactionSource } from './types';

const ME = null;

function foodId(): string {
  const food = listCategories().find((category) => category.name === 'Food');
  if (!food) throw new Error('No Food category');
  return food.id;
}

function addBillExpense(amountPaise: number) {
  return addTransaction({ amountPaise, categoryId: foodId(), note: 'Karafa', source: TransactionSource.Manual });
}

function person(name: string): string {
  return findOrCreatePerson({ name, phone: null }).id;
}

const TAX = [
  { label: 'CGST 2.5%', amountPaise: 13850 },
  { label: 'SGST 2.5%', amountPaise: 13850 },
];

// The Karafa bill: items ₹5,542, tax and round-off ₹277, grand total ₹5,819.
function karafaItems(asha: string, ravi: string, kiran: string): BillItemDraft[] {
  return [
    { name: 'Peppermint Tea', quantity: 1, amountPaise: 32500, people: [ME] },
    { name: 'Nyla Water 660 Ml', quantity: 3, amountPaise: 59700, people: [ME, asha, ravi] },
    { name: 'Sea Salt Crèma Matcha', quantity: 4, amountPaise: 180000, people: [ME, asha, ravi, kiran] },
    { name: 'Grilled Veggie Sandwich', quantity: 1, amountPaise: 57500, people: [] },
    { name: 'Green Pea Hummus With Chicken Toast', quantity: 1, amountPaise: 49500, people: [asha] },
    { name: 'Matcha Latte', quantity: 1, amountPaise: 42500, people: [asha] },
    { name: 'Cilantro Lime Chicken Tacos', quantity: 1, amountPaise: 47500, people: [ravi] },
    { name: 'Chicken Burger', quantity: 1, amountPaise: 57500, people: [ravi] },
    { name: 'Peri Peri French Fries', quantity: 1, amountPaise: 27500, people: [kiran] },
  ];
}

beforeEach(() => {
  openMemoryDatabase();
});

describe('bills', () => {
  it('saves the items and splits the bill by who had what', () => {
    const [asha, ravi, kiran] = [person('Asha'), person('Ravi'), person('Kiran')];
    const expense = addBillExpense(581900);
    saveBill(expense.id, expense.amountPaise, { items: karafaItems(asha, ravi, kiran), extras: TAX, photoPath: 'bills/karafa.jpg' });

    const bill = getBill(expense.id);
    expect(bill?.items.map((item) => item.name)).toEqual(karafaItems(asha, ravi, kiran).map((item) => item.name));
    expect(bill?.items[1]).toMatchObject({
      quantity: 3,
      amountPaise: 59700,
      people: [
        { personId: null, name: null },
        { personId: asha, name: 'Asha' },
        { personId: ravi, name: 'Ravi' },
      ],
    });
    expect(bill?.items[3].people).toEqual([]);
    expect(bill?.extras).toEqual(TAX);
    expect(bill?.photoPath).toBe('bills/karafa.jpg');

    expect(getSplitShares(expense.id).map((share) => [share.personName, share.sharePaise])).toEqual([
      ['Asha', 163800],
      ['Ravi', 176800],
      ['Kiran', 79400],
    ]);
    const saved = getTransaction(expense.id);
    expect(saved).toMatchObject({ mySharePaise: 161900, splitMode: SplitMode.Custom });
    // Totals count only the user's share.
    expect(monthTotals([monthKey(expense.occurredAt)])[0].totalPaise).toBe(161900);
    expect(listPersonBalances().map((balance) => balance.owedPaise)).toEqual([176800, 163800, 79400]);
  });

  it('keeps paid marks for people who stay when the bill is saved again', () => {
    const [asha, ravi, kiran] = [person('Asha'), person('Ravi'), person('Kiran')];
    const expense = addBillExpense(581900);
    saveBill(expense.id, expense.amountPaise, { items: karafaItems(asha, ravi, kiran), extras: TAX, photoPath: null });
    setSharePaid(expense.id, asha, true);

    // Kiran's fries were the user's after all, and Kiran leaves the matcha.
    const items = karafaItems(asha, ravi, kiran).map((item) => ({ ...item, people: item.people.filter((id) => id !== kiran) }));
    saveBill(expense.id, expense.amountPaise, { items, extras: TAX, photoPath: null });

    const shares = getSplitShares(expense.id);
    expect(shares.map((share) => share.personName)).toEqual(['Asha', 'Ravi']);
    expect(shares[0].paidAt).not.toBeNull();
    expect(shares[1].paidAt).toBeNull();
    expect(getBill(expense.id)?.items).toHaveLength(9);
  });

  it('removes the split when no one else had anything', () => {
    const asha = person('Asha');
    const expense = addBillExpense(30000);
    saveSplit(expense.id, { mode: SplitMode.Equal, includeMe: true, people: [{ personId: asha, sharePaise: 0 }] });

    saveBill(expense.id, expense.amountPaise, { items: [{ name: 'Groceries', quantity: 1, amountPaise: 30000, people: [] }], extras: [], photoPath: null });

    expect(getSplitShares(expense.id)).toEqual([]);
    expect(getTransaction(expense.id)).toMatchObject({ mySharePaise: null, splitMode: null });
  });

  it('refuses items and charges that do not add up to the expense, and saves nothing', () => {
    const expense = addBillExpense(581900);
    const draft: BillDraft = { items: karafaItems(person('Asha'), person('Ravi'), person('Kiran')), extras: [{ label: 'Round off', amountPaise: -10 }], photoPath: null };

    expect(() => saveBill(expense.id, expense.amountPaise, draft)).toThrow(new SplitError('The items and charges add up to ₹5,541.90, not ₹5,819.'));
    expect(getBill(expense.id)).toBeNull();
    expect(getSplitShares(expense.id)).toEqual([]);
  });

  it('saves the printed bill: tax of ₹138.55 each and a round-off of -₹0.10', () => {
    const expense = addBillExpense(581900);
    const extras = [
      { label: 'CGST 2.5%', amountPaise: 13855 },
      { label: 'SGST 2.5%', amountPaise: 13855 },
      { label: 'Round off', amountPaise: -10 },
    ];
    saveBill(expense.id, expense.amountPaise, { items: karafaItems(person('Asha'), person('Ravi'), person('Kiran')), extras, photoPath: null });
    expect(getBill(expense.id)?.extras).toEqual(extras);
    expect(getTransaction(expense.id)?.mySharePaise).toBe(161900);
  });

  it('refuses an item with no name or quantity', () => {
    const expense = addBillExpense(10000);
    const item = { name: 'Tea', quantity: 1, amountPaise: 10000, people: [] };
    expect(() => saveBill(expense.id, expense.amountPaise, { items: [{ ...item, name: '  ' }], extras: [], photoPath: null })).toThrow('Give each item a name.');
    expect(() => saveBill(expense.id, expense.amountPaise, { items: [{ ...item, quantity: 0 }], extras: [], photoPath: null })).toThrow('Give each item a quantity.');
  });

  it('drops zero extras and names an unnamed one', () => {
    const expense = addBillExpense(10500);
    saveBill(expense.id, expense.amountPaise, {
      items: [{ name: 'Tea', quantity: 1, amountPaise: 10000, people: [] }],
      extras: [
        { label: '', amountPaise: 500 },
        { label: 'Round off', amountPaise: 0 },
      ],
      photoPath: null,
    });
    expect(getBill(expense.id)?.extras).toEqual([{ label: 'Other', amountPaise: 500 }]);
  });

  it('deletes the items with the expense', () => {
    const expense = addBillExpense(10000);
    saveBill(expense.id, expense.amountPaise, { items: [{ name: 'Tea', quantity: 1, amountPaise: 10000, people: [ME] }], extras: [], photoPath: null });
    deleteTransaction(expense.id);
    expect(getBill(expense.id)).toBeNull();
  });

  it('has no bill for an expense without items', () => {
    expect(getBill(addBillExpense(10000).id)).toBeNull();
  });

  it('adds a new expense with its items in one step', () => {
    const [asha, ravi, kiran] = [person('Asha'), person('Ravi'), person('Kiran')];
    const saved = addBill(
      { amountPaise: 581900, categoryId: foodId(), note: 'Karafa', source: TransactionSource.Manual },
      { items: karafaItems(asha, ravi, kiran), extras: TAX, photoPath: null },
    );
    expect(saved).toMatchObject({ amountPaise: 581900, note: 'Karafa', billItemCount: 9, mySharePaise: 161900, splitMode: SplitMode.Custom });
    expect(getSplitShares(saved.id)).toHaveLength(3);
  });

  it('saves nothing when a new bill does not add up', () => {
    expect(() =>
      addBill(
        { amountPaise: 581900, categoryId: foodId(), note: 'Karafa', source: TransactionSource.Manual },
        { items: karafaItems(person('Asha'), person('Ravi'), person('Kiran')), extras: [], photoPath: null },
      ),
    ).toThrow(SplitError);
    expect(listTransactions({ limit: 10 })).toEqual([]);
  });

  it('saves nothing when the new expense is not valid', () => {
    expect(() =>
      addBill(
        { amountPaise: 10000, categoryId: 'no-such-category', note: 'Tea', source: TransactionSource.Manual },
        { items: [{ name: 'Tea', quantity: 1, amountPaise: 10000, people: [] }], extras: [], photoPath: null },
      ),
    ).toThrow('Unknown category');
    expect(listTransactions({ limit: 10 })).toEqual([]);
  });

  it('changes the total when the bill is saved with a new total', () => {
    const asha = person('Asha');
    const expense = addBillExpense(20000);
    saveBill(expense.id, 25000, {
      items: [
        { name: 'Tea', quantity: 1, amountPaise: 10000, people: [ME] },
        { name: 'Cake', quantity: 1, amountPaise: 15000, people: [asha] },
      ],
      extras: [],
      photoPath: null,
    });
    expect(getTransaction(expense.id)).toMatchObject({ amountPaise: 25000, mySharePaise: 10000 });
    expect(getSplitShares(expense.id).map((share) => share.sharePaise)).toEqual([15000]);
  });

  it('refuses a new amount for a bill from the expense editor', () => {
    const expense = addBillExpense(10000);
    saveBill(expense.id, 10000, { items: [{ name: 'Tea', quantity: 1, amountPaise: 10000, people: [] }], extras: [], photoPath: null });
    const changes = { amountPaise: 12000, categoryId: expense.categoryId, activityId: null, paymentMethodId: null, note: 'Karafa', occurredAt: expense.occurredAt };
    expect(() => updateTransaction(expense.id, changes)).toThrow('Change the total of a bill in the bill editor.');
    expect(getTransaction(expense.id)?.amountPaise).toBe(10000);
    // Other fields can still change.
    updateTransaction(expense.id, { ...changes, amountPaise: 10000, note: 'Cafe' });
    expect(getTransaction(expense.id)?.note).toBe('Cafe');
  });

  it('gives every item back to the user when the split is removed', () => {
    const [asha, ravi, kiran] = [person('Asha'), person('Ravi'), person('Kiran')];
    const expense = addBillExpense(581900);
    saveBill(expense.id, 581900, { items: karafaItems(asha, ravi, kiran), extras: TAX, photoPath: null });
    removeSplit(expense.id);
    expect(getBill(expense.id)?.items.every((item) => item.people.length === 0)).toBe(true);
    expect(getTransaction(expense.id)).toMatchObject({ mySharePaise: null, splitMode: null, billItemCount: 9 });
  });
});

describe('listBillPhotoPaths', () => {
  it('lists the photos of saved bills, and drops one when its bill is deleted', () => {
    const item: BillItemDraft = { name: 'Thali', quantity: 1, amountPaise: 30000, people: [] };
    const first = addBillExpense(30000);
    const second = addBillExpense(30000);
    saveBill(first.id, 30000, { items: [item], extras: [], photoPath: 'bill-photos/a.jpg' });
    saveBill(second.id, 30000, { items: [item], extras: [], photoPath: 'bill-photos/b.jpg' });
    addBillExpense(5000);
    expect(listBillPhotoPaths().sort()).toEqual(['bill-photos/a.jpg', 'bill-photos/b.jpg']);
    deleteTransaction(first.id);
    expect(listBillPhotoPaths()).toEqual(['bill-photos/b.jpg']);
  });
});
