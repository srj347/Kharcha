// Runs with TZ=Asia/Kolkata (see the "test" npm script).
import { SplitMode } from '@/db/types';

import {
  avatarTint,
  buildUpiLink,
  initials,
  joinNames,
  normalizePhone,
  shareGroup,
  sharePersonInSplit,
  sharePersonTotal,
  type SplitExpense,
  type SplitPart,
} from './split-format';

const NOW = new Date(2026, 10, 20, 12, 0).getTime();
const payee = { upiId: 'suraj@okhdfc', name: 'Suraj Verma' };
const dinner: SplitExpense = { title: 'Dinner', amountPaise: 120000, mySharePaise: 40000, mode: SplitMode.Equal, occurredAt: new Date(2026, 10, 12, 21, 0).getTime() };

describe('normalizePhone', () => {
  it('adds the Indian code to local numbers', () => {
    expect(normalizePhone('98765 43210')).toBe('919876543210');
    expect(normalizePhone('098765-43210')).toBe('919876543210');
    expect(normalizePhone('+91 98765 43210')).toBe('919876543210');
    expect(normalizePhone('+1 (415) 555-0100')).toBe('14155550100');
    expect(normalizePhone('0044 20 7946 0958')).toBe('442079460958');
  });

  it('rejects short numbers', () => {
    expect(normalizePhone('12345')).toBeNull();
    expect(normalizePhone('')).toBeNull();
  });
});

describe('names', () => {
  it('makes initials and joins names', () => {
    expect(initials('Rahul Kumar Sharma')).toBe('RS');
    expect(initials(' amit ')).toBe('A');
    expect(joinNames(['Amit'])).toBe('Amit');
    expect(joinNames(['Amit', 'Neha', 'me'])).toBe('Amit, Neha and me');
  });

  it('gives a person the same colour every time', () => {
    expect(avatarTint('abc')).toBe(avatarTint('abc'));
  });
});

describe('buildUpiLink', () => {
  it('fills in the amount and encodes the name and note', () => {
    expect(buildUpiLink(payee, 40000, 'Dinner & drinks')).toBe('upi://pay?pa=suraj@okhdfc&pn=Suraj%20Verma&am=400.00&cu=INR&tn=Dinner%20drinks');
  });

  it('leaves the amount out when there is none', () => {
    expect(buildUpiLink(payee, null, '')).toBe('upi://pay?pa=suraj@okhdfc&pn=Suraj%20Verma&cu=INR');
  });

  it('keeps the note plain and uses the UPI handle when there is no name', () => {
    expect(buildUpiLink({ upiId: 'test@okaxis', name: null }, 15000, 'Food · 27 Nov')).toBe('upi://pay?pa=test@okaxis&pn=test&am=150.00&cu=INR&tn=Food%2027%20Nov');
  });
});

describe('share messages', () => {
  const parts: SplitPart[] = [
    { name: 'Rahul Sharma', sharePaise: 40000, paid: false },
    { name: 'Amit', sharePaise: 40000, paid: true },
  ];

  it('tells one person their share and how to pay', () => {
    const model = sharePersonInSplit(dinner, parts, parts[0], payee, NOW);
    expect(model).toMatchObject({ kicker: 'Rahul’s share', amountPaise: 40000, qrAmountPaise: 40000, title: 'Dinner · 12 Nov' });
    expect(model.message).toBe(
      [
        'Hi Rahul,',
        'Your share for *Dinner* (12 Nov) is *₹400*.',
        'The bill was ₹1,200 split equally among 3 with Amit and me.',
        '',
        'Pay by UPI to *Suraj Verma*',
        'UPI ID: suraj@okhdfc',
        'Scan the QR in the image. The amount is filled in.',
      ].join('\n'),
    );
  });

  it('says "Pay by UPI" when the holder name is not saved', () => {
    expect(sharePersonInSplit(dinner, parts, parts[0], { upiId: 'test@okaxis', name: null }, NOW).message).toContain('\nPay by UPI\nUPI ID: test@okaxis');
  });

  it('leaves out the payment lines without a UPI ID', () => {
    expect(sharePersonInSplit(dinner, parts, parts[0], null, NOW).message).not.toContain('UPI');
  });

  it('adds up everything a person owes', () => {
    const taxi: SplitExpense = { ...dinner, title: 'Taxi', amountPaise: 30000, mySharePaise: 0, occurredAt: new Date(2026, 10, 14).getTime() };
    const model = sharePersonTotal('Rahul Sharma', [{ expense: dinner, sharePaise: 40000, othersCount: 2 }, { expense: taxi, sharePaise: 30000, othersCount: 1 }], payee, NOW);
    expect(model.amountPaise).toBe(70000);
    expect(model.qrAmountPaise).toBe(70000);
    expect(model.message).toContain('Your total for 2 expenses is *₹700*:');
    expect(model.message).toContain('• Taxi (14 Nov, of ₹300): ₹300');
  });

  it('counts everyone in the split when one expense is owed', () => {
    expect(sharePersonTotal('Rahul', [{ expense: dinner, sharePaise: 40000, othersCount: 2 }], payee, NOW).summary).toBe('₹1,200 split equally among 3');
  });

  it('shows the whole split, with an amount in the QR only when unpaid shares match', () => {
    const model = shareGroup(dinner, parts, payee, NOW);
    expect(model.qrAmountPaise).toBe(40000);
    expect(model.message).toContain('• Amit: ₹400 ✓ paid');
    expect(model.message).toContain('• Me: ₹400');
    expect(model.message).not.toContain('Me: ₹400 ✓');
    const uneven = shareGroup({ ...dinner, mode: SplitMode.Custom }, [parts[0], { name: 'Neha', sharePaise: 20000, paid: false }], payee, NOW);
    expect(uneven.qrAmountPaise).toBeNull();
    expect(uneven.summary).toBe('₹1,200 split by amount among 3');
  });

  describe('a bill split by items', () => {
    const lunch: SplitExpense = {
      ...dinner,
      title: 'Karafa',
      amountPaise: 300000,
      mySharePaise: 100000,
      mode: SplitMode.Custom,
      byItems: true,
      myBill: { items: [{ name: 'Peppermint Tea', quantity: 1, partPaise: 95000, sharedBy: 1 }], extrasPaise: 5000, extrasLabel: 'Tax and charges', extrasDetail: 'split equally' },
    };
    const asha: SplitPart = {
      name: 'Asha',
      sharePaise: 200000,
      paid: false,
      bill: {
        items: [
          { name: 'Matcha', quantity: 4, partPaise: 150000, sharedBy: 2 },
          { name: 'Latte', quantity: 1, partPaise: 40000, sharedBy: 1 },
        ],
        extrasPaise: 10000,
        extrasLabel: 'Tax and charges',
        extrasDetail: 'split equally',
      },
    };

    it('lists the person’s items and their part of the tax', () => {
      const model = sharePersonInSplit(lunch, [asha], asha, null, NOW);
      expect(model.summary).toBe('₹3,000 split by items among 2');
      expect(model.lines.map((line) => [line.label, line.detail, line.amountPaise])).toEqual([
        ['Matcha', '×4, shared by 2', 150000],
        ['Latte', null, 40000],
        ['Tax and charges', 'split equally', 10000],
      ]);
      expect(model.message).toContain('You had:\n• Matcha (×4, shared by 2): ₹1,500\n• Latte: ₹400\n• Tax and charges (split equally): ₹100\n');
    });

    it('names each person’s items in the group message', () => {
      const model = shareGroup(lunch, [asha], null, NOW);
      expect(model.message).toContain('• Asha (Matcha, Latte): ₹2,000');
      expect(model.message).toContain('• Me (Peppermint Tea): ₹1,000');
    });
  });
});
