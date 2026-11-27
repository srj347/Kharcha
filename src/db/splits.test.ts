/**
 * @jest-environment node
 */
import { monthKey, dayKey } from '@/shared/utils/date';

import { createActivity, getActivitySummary } from './activities.repo';
import { listCategories } from './categories.repo';
import { monthPaymentTotals } from './payment-methods.repo';
import { rebalance, splitCustom, splitEqually, SplitError } from './split-math';
import {
  findOrCreatePerson,
  getSplitShares,
  getSplitSummary,
  listPersonBalances,
  listRecentPeople,
  listRecentUnsplit,
  listSplits,
  markPersonPaid,
  markPersonUnpaid,
  removeSplit,
  saveSplit,
  setSharePaid,
} from './splits.repo';
import { openMemoryDatabase } from './testing/memory-db';
import {
  activityCategoryTotals,
  addTransaction,
  dayTotal,
  deleteTransaction,
  getTransaction,
  monthCategoryTotals,
  monthTotals,
  updateTransaction,
} from './transactions.repo';
import { SplitMode, TransactionSource } from './types';

function foodId(): string {
  const found = listCategories().find((category) => category.name === 'Food');
  if (!found) throw new Error('No Food category');
  return found.id;
}

function addDinner(amountPaise: number, activityId: string | null = null) {
  return addTransaction({ amountPaise, categoryId: foodId(), activityId, note: 'Dinner', source: TransactionSource.Manual });
}

function people(...names: string[]) {
  return names.map((name) => findOrCreatePerson({ name, phone: null }));
}

function equalDraft(personIds: string[], includeMe = true) {
  return { mode: SplitMode.Equal, includeMe, people: personIds.map((personId) => ({ personId, sharePaise: 0 })) };
}

beforeEach(() => {
  openMemoryDatabase();
});

describe('split math', () => {
  it('gives the others whole rupees and the user the rest', () => {
    expect(splitEqually(100000, 2, true)).toEqual({ mySharePaise: 33400, sharesPaise: [33300, 33300] });
    expect(splitEqually(120000, 2, true)).toEqual({ mySharePaise: 40000, sharesPaise: [40000, 40000] });
  });

  it('spreads paise over the others when the user is not in the split', () => {
    expect(splitEqually(100001, 2, false)).toEqual({ mySharePaise: 0, sharesPaise: [50001, 50000] });
  });

  it('falls back to paise when the amount is under a rupee each', () => {
    expect(splitEqually(150, 2, true)).toEqual({ mySharePaise: 50, sharesPaise: [50, 50] });
  });

  it('always adds up to the amount', () => {
    for (const total of [1, 99, 101, 9999, 123457, 99999999]) {
      for (const count of [1, 2, 3, 7]) {
        for (const includeMe of [true, false]) {
          if (total < count + (includeMe ? 1 : 0)) continue;
          const split = splitEqually(total, count, includeMe);
          expect(split.mySharePaise + split.sharesPaise.reduce((sum, share) => sum + share, 0)).toBe(total);
          expect(split.sharesPaise.every((share) => share > 0)).toBe(true);
        }
      }
    }
  });

  it('gives the user what is left in a custom split', () => {
    expect(splitCustom(120000, [50000, 20000])).toEqual({ mySharePaise: 50000, sharesPaise: [50000, 20000] });
    expect(() => splitCustom(120000, [100000, 30000])).toThrow(SplitError);
    expect(() => splitCustom(120000, [0])).toThrow(SplitError);
    expect(() => splitEqually(120000, 0, true)).toThrow(SplitError);
  });

  it('keeps custom amounts when the expense changes, if they still fit', () => {
    expect(rebalance(150000, SplitMode.Custom, 50000, [50000, 20000])).toMatchObject({ mode: SplitMode.Custom, reset: false, mySharePaise: 80000 });
    expect(rebalance(60000, SplitMode.Custom, 50000, [50000, 20000])).toMatchObject({ mode: SplitMode.Equal, reset: true, sharesPaise: [20000, 20000] });
  });
});

describe('splits repository', () => {
  it('counts only the user share in every total', () => {
    const activity = createActivity({ name: 'Goa', icon: 'airplane', tint: 'blue' });
    const dinner = addDinner(120000, activity.id);
    addDinner(10000, activity.id);
    const [rahul, amit] = people('Rahul', 'Amit');
    saveSplit(dinner.id, equalDraft([rahul.id, amit.id]));

    const month = monthKey(dinner.occurredAt);
    expect(dayTotal(dayKey(dinner.occurredAt))).toBe(50000);
    expect(monthTotals([month])[0].totalPaise).toBe(50000);
    expect(monthCategoryTotals(month)[0].totalPaise).toBe(50000);
    expect(activityCategoryTotals(activity.id)[0].totalPaise).toBe(50000);
    expect(getActivitySummary(activity.id)?.totalPaise).toBe(50000);
    expect(monthPaymentTotals(month).reduce((sum, row) => sum + row.totalPaise, 0)).toBe(50000);
    expect(getTransaction(dinner.id)).toMatchObject({ amountPaise: 120000, mySharePaise: 40000, splitMode: SplitMode.Equal });
  });

  it('leaves out a category with nothing left after splits', () => {
    const dinner = addDinner(120000);
    saveSplit(dinner.id, equalDraft(people('Rahul').map((person) => person.id), false));
    const month = monthKey(dinner.occurredAt);
    expect(monthCategoryTotals(month)).toEqual([]);
    expect(monthPaymentTotals(month)).toEqual([]);
    expect(monthTotals([month])[0].totalPaise).toBe(0);
  });

  it('counts the full amount again when the split is removed', () => {
    const dinner = addDinner(120000);
    saveSplit(dinner.id, equalDraft(people('Rahul').map((person) => person.id)));
    removeSplit(dinner.id);
    expect(dayTotal(dayKey(dinner.occurredAt))).toBe(120000);
    expect(getSplitShares(dinner.id)).toEqual([]);
    expect(getTransaction(dinner.id)?.mySharePaise).toBeNull();
  });

  it('tracks who has paid and what each person owes', () => {
    const dinner = addDinner(120000);
    const taxi = addDinner(30000);
    const [rahul, amit] = people('Rahul', 'Amit');
    saveSplit(dinner.id, equalDraft([rahul.id, amit.id]));
    saveSplit(taxi.id, equalDraft([rahul.id], false));

    expect(listPersonBalances().map((balance) => [balance.name, balance.owedPaise, balance.openCount])).toEqual([
      ['Rahul', 70000, 2],
      ['Amit', 40000, 1],
    ]);
    setSharePaid(dinner.id, amit.id, true);
    expect(getSplitSummary(dinner.id)).toMatchObject({ peopleCount: 2, paidCount: 1, owedPaise: 40000, names: ['Rahul', 'Amit'] });

    const changed = markPersonPaid(rahul.id);
    expect(changed).toHaveLength(2);
    expect(listPersonBalances()).toEqual([]);
    markPersonUnpaid(rahul.id, changed);
    expect(listPersonBalances()[0]).toMatchObject({ name: 'Rahul', owedPaise: 70000 });
  });

  it('keeps paid marks when the split is edited', () => {
    const dinner = addDinner(90000);
    const [rahul, amit, neha] = people('Rahul', 'Amit', 'Neha');
    saveSplit(dinner.id, equalDraft([rahul.id, amit.id]));
    setSharePaid(dinner.id, rahul.id, true);
    saveSplit(dinner.id, equalDraft([rahul.id, neha.id]));
    expect(getSplitShares(dinner.id).map((share) => [share.personName, share.sharePaise, share.paidAt !== null])).toEqual([
      ['Rahul', 30000, true],
      ['Neha', 30000, false],
    ]);
  });

  it('splits again when the amount changes', () => {
    const dinner = addDinner(120000);
    const [rahul, amit] = people('Rahul', 'Amit');
    saveSplit(dinner.id, equalDraft([rahul.id, amit.id]));
    const changes = { amountPaise: 150000, categoryId: foodId(), activityId: null, paymentMethodId: null, note: 'Dinner', occurredAt: dinner.occurredAt };
    expect(updateTransaction(dinner.id, changes)).toEqual({ splitReset: false });
    expect(getTransaction(dinner.id)?.mySharePaise).toBe(50000);
    expect(getSplitShares(dinner.id).map((share) => share.sharePaise)).toEqual([50000, 50000]);

    saveSplit(dinner.id, { mode: SplitMode.Custom, includeMe: true, people: [{ personId: rahul.id, sharePaise: 100000 }, { personId: amit.id, sharePaise: 40000 }] });
    expect(updateTransaction(dinner.id, { ...changes, amountPaise: 90000 })).toEqual({ splitReset: true });
    expect(getTransaction(dinner.id)).toMatchObject({ splitMode: SplitMode.Equal, mySharePaise: 30000 });
  });

  it('removes the shares with the expense', () => {
    const dinner = addDinner(120000);
    saveSplit(dinner.id, equalDraft(people('Rahul').map((person) => person.id)));
    deleteTransaction(dinner.id);
    expect(listPersonBalances()).toEqual([]);
    expect(listSplits(10)).toEqual([]);
  });

  it('finds a person again by phone, then by name', () => {
    const fromContacts = findOrCreatePerson({ name: 'Rahul Sharma', phone: '919876543210' });
    expect(findOrCreatePerson({ name: 'Rahul S', phone: '919876543210' }).id).toBe(fromContacts.id);
    expect(findOrCreatePerson({ name: 'rahul sharma', phone: null }).id).toBe(fromContacts.id);
    expect(findOrCreatePerson({ name: 'Amit', phone: null }).id).not.toBe(fromContacts.id);
  });

  it('lists recent people and expenses that are not split', () => {
    const dinner = addDinner(120000);
    const lunch = addDinner(50000);
    const [rahul] = people('Rahul', 'Amit');
    saveSplit(dinner.id, equalDraft([rahul.id]));
    expect(listRecentPeople(5).map((person) => person.name)).toEqual(['Rahul', 'Amit']);
    expect(listRecentUnsplit(5).map((row) => row.id)).toEqual([lunch.id]);
  });
});
