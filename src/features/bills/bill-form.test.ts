/**
 * @jest-environment node
 */
import { cleanAmount, readBillForm, reconcile, toggleEveryone, togglePerson, type BillForm, type ItemRow } from './bill-form';

function item(name: string, amountText: string, people: (string | null)[] = [], quantityText = ''): ItemRow {
  return { key: name, name, quantityText, amountText, people };
}

// The Karafa bill as printed: tax shows one decimal (138.5 for 138.55).
const KARAFA: BillForm = {
  items: [
    item('Peppermint Tea', '325'),
    item('Nyla Water 660 Ml', '597', [null, 'asha', 'ravi'], '3'),
    item('Sea Salt Crèma Matcha', '1800', [null, 'asha', 'ravi', 'kiran'], '4'),
    item('Grilled Veggie Sandwich', '575'),
    item('Green Pea Hummus With Chicken Toast', '495', ['asha']),
    item('Matcha Latte', '425', ['asha']),
    item('Cilantro Lime Chicken Tacos', '475', ['ravi']),
    item('Chicken Burger', '575', ['ravi']),
    item('Peri Peri French Fries', '275', ['kiran']),
  ],
  extras: [
    { key: 'c', label: 'CGST 2.5%', amountText: '138.5', negative: false },
    { key: 's', label: 'SGST 2.5%', amountText: '138.5', negative: false },
    { key: 'r', label: 'Round off', amountText: '0.1', negative: true },
  ],
  totalText: '5819',
  photoPath: null,
};

describe('reconcile', () => {
  it('puts a difference of up to ₹1 into the round-off line', () => {
    const printed = [
      { label: 'CGST 2.5%', amountPaise: 13850 },
      { label: 'SGST 2.5%', amountPaise: 13850 },
      { label: 'Round off', amountPaise: -10 },
    ];
    // ₹5,542 + ₹277 − ₹0.10 = ₹5,818.90, ₹0.10 short of ₹5,819.
    expect(reconcile(554200, printed, 581900)).toEqual({ extras: printed.slice(0, 2), roundOffPaise: 10 });
  });

  it('adds a round-off line when the bill has none', () => {
    expect(reconcile(10000, [], 10040)).toEqual({ extras: [{ label: 'Round off', amountPaise: 40 }], roundOffPaise: 40 });
    expect(reconcile(10000, [], 9900)).toEqual({ extras: [{ label: 'Round off', amountPaise: -100 }], roundOffPaise: -100 });
  });

  it('refuses a difference of more than ₹1', () => {
    expect(reconcile(10000, [], 10101)).toEqual({ message: 'The items and charges add up to ₹100, but the bill total is ₹101.01.' });
  });
});

describe('readBillForm', () => {
  it('reads the printed Karafa bill and splits it', () => {
    const outcome = readBillForm(KARAFA);
    if (!outcome.ok) throw new Error(outcome.message);
    expect(outcome.totalPaise).toBe(581900);
    expect(outcome.roundOffPaise).toBe(10);
    expect(outcome.draft.items[1]).toEqual({ name: 'Nyla Water 660 Ml', quantity: 3, amountPaise: 59700, people: [null, 'asha', 'ravi'] });
    expect(outcome.draft.extras).toEqual([
      { label: 'CGST 2.5%', amountPaise: 13850 },
      { label: 'SGST 2.5%', amountPaise: 13850 },
    ]);
    expect(outcome.split.mySharePaise).toBe(161900);
    expect(outcome.split.shares.map((share) => share.sharePaise)).toEqual([163800, 176800, 79400]);
  });

  it('uses the items and charges as the total when none is typed', () => {
    const outcome = readBillForm({ ...KARAFA, totalText: '' });
    expect(outcome.ok && outcome.totalPaise).toBe(581890);
  });

  it('skips blank rows', () => {
    const outcome = readBillForm({ items: [item('Tea', '100'), item('', '')], extras: [{ key: 'x', label: 'Tip', amountText: '', negative: false }], totalText: '', photoPath: null });
    expect(outcome.ok && outcome.draft).toEqual({ items: [{ name: 'Tea', quantity: 1, amountPaise: 10000, people: [] }], extras: [], photoPath: null });
  });

  it('names what is missing', () => {
    const base: BillForm = { items: [], extras: [], totalText: '', photoPath: null };
    expect(readBillForm(base)).toEqual({ ok: false, message: 'Add the items on the bill.' });
    expect(readBillForm({ ...base, items: [item('', '100')] })).toEqual({ ok: false, message: 'Give each item a name.' });
    expect(readBillForm({ ...base, items: [item('Tea', '')] })).toEqual({ ok: false, message: 'Enter the amount for Tea.' });
    expect(readBillForm({ ...base, items: [item('Tea', '100', [], '0')] })).toEqual({ ok: false, message: 'Check the quantity of Tea.' });
    expect(readBillForm({ ...base, items: [item('Tea', '100')], totalText: '500' })).toEqual({
      ok: false,
      message: 'The items and charges add up to ₹100, but the bill total is ₹500.',
    });
  });

  it('takes a discount off', () => {
    const outcome = readBillForm({
      items: [item('Tea', '100', [null]), item('Cake', '100', ['a'])],
      extras: [{ key: 'd', label: 'Discount', amountText: '20', negative: true }],
      totalText: '',
      photoPath: null,
    });
    expect(outcome.ok && outcome.totalPaise).toBe(18000);
    expect(outcome.ok && outcome.split.mySharePaise).toBe(9000);
  });

  it('passes on a split error', () => {
    const outcome = readBillForm({
      items: [item('Tea', '100', [null]), item('Water', '5', ['a'])],
      extras: [{ key: 'd', label: 'Discount', amountText: '15', negative: true }],
      totalText: '',
      photoPath: null,
    });
    expect(outcome).toEqual({ ok: false, message: 'The discount is more than what someone had.' });
  });
});

describe('toggles', () => {
  it('adds or takes off one person', () => {
    expect(togglePerson([], 'a')).toEqual(['a']);
    expect(togglePerson([null, 'a'], 'a')).toEqual([null]);
  });

  it('puts everyone on, or clears the item', () => {
    expect(toggleEveryone(['a'], [null, 'a', 'b'])).toEqual([null, 'a', 'b']);
    expect(toggleEveryone(['b', null, 'a'], [null, 'a', 'b'])).toEqual([]);
  });
});

describe('cleanAmount', () => {
  it('keeps digits, one dot and two decimals', () => {
    expect(cleanAmount('₹1,234.567')).toBe('1234.56');
    expect(cleanAmount('12.3.4')).toBe('12.34');
    expect(cleanAmount('123456789')).toBe('1234567');
  });
});
