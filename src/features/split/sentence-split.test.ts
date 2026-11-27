/**
 * @jest-environment node
 */
import { listCategories } from '@/db/categories.repo';
import { findOrCreatePerson, getSplitShares, listRecentPeople, saveSplit } from '@/db/splits.repo';
import { openMemoryDatabase } from '@/db/testing/memory-db';
import { addTransaction, getTransaction } from '@/db/transactions.repo';
import { SplitMode, TransactionSource } from '@/db/types';

import { applySentenceSplit, splitFromParams, splitToParams, SplitNext } from './sentence-split';

function addDinner(amountPaise = 120000): string {
  const food = listCategories().find((category) => category.name === 'Food');
  return addTransaction({ amountPaise, categoryId: food?.id ?? '', note: 'Dinner', source: TransactionSource.Voice }).id;
}

describe('applySentenceSplit', () => {
  beforeEach(() => {
    openMemoryDatabase();
  });

  it('splits equally with saved people by first name and adds unknown names', () => {
    const rahul = findOrCreatePerson({ name: 'Rahul Sharma', phone: '919876543210' });
    const id = addDinner();

    expect(applySentenceSplit(id, { names: ['Rahul', 'Amit'], ways: null, includeMe: true })).toBe(SplitNext.Detail);

    const shares = getSplitShares(id);
    expect(shares.map((share) => [share.personId === rahul.id, share.personName, share.sharePaise])).toEqual([
      [true, 'Rahul Sharma', 40000],
      [false, 'Amit', 40000],
    ]);
    expect(getTransaction(id)).toMatchObject({ splitMode: SplitMode.Equal, mySharePaise: 40000 });
    expect(listRecentPeople(10).find((person) => person.name === 'Amit')?.phone).toBeNull();
  });

  it('matches the person split with last when two share a first name', () => {
    findOrCreatePerson({ name: 'Rahul Sharma', phone: '919999999999' });
    const splitWith = findOrCreatePerson({ name: 'Rahul Verma', phone: '911111111111' });
    saveSplit(addDinner(), { mode: SplitMode.Equal, includeMe: true, people: [{ personId: splitWith.id, sharePaise: 0 }] });
    const id = addDinner();
    applySentenceSplit(id, { names: ['rahul'], ways: null, includeMe: true });
    expect(getSplitShares(id)[0].personId).toBe(splitWith.id);
  });

  it('gives the others the whole cost when the user is left out', () => {
    const id = addDinner();
    applySentenceSplit(id, { names: ['Rahul', 'Amit'], ways: 2, includeMe: false });
    expect(getSplitShares(id).map((share) => share.sharePaise)).toEqual([60000, 60000]);
    expect(getTransaction(id)?.mySharePaise).toBe(0);
  });

  it('opens the editor for a head count with no names, and saves nothing', () => {
    const id = addDinner();
    expect(applySentenceSplit(id, { names: [], ways: 3, includeMe: true })).toBe(SplitNext.Editor);
    expect(getTransaction(id)?.splitMode).toBeNull();
  });

  it('opens the editor when the head count has more people than named', () => {
    const id = addDinner();
    expect(applySentenceSplit(id, { names: ['Rahul'], ways: 4, includeMe: true })).toBe(SplitNext.Editor);
    expect(getSplitShares(id)).toHaveLength(1);
  });

  it('opens the editor when the amount is too small to split', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const id = addDinner(2);
    expect(applySentenceSplit(id, { names: ['Rahul', 'Amit', 'Neha'], ways: null, includeMe: true })).toBe(SplitNext.Editor);
    expect(getTransaction(id)?.splitMode).toBeNull();
    warn.mockRestore();
  });
});

describe('split params', () => {
  it('survive the trip through screen params', () => {
    const split = { names: ['Rahul', 'Amit'], ways: 3, includeMe: false };
    expect(splitFromParams(splitToParams(split))).toEqual(split);
    expect(splitFromParams(splitToParams({ names: [], ways: null, includeMe: true }))).toEqual({ names: [], ways: null, includeMe: true });
  });

  it('are empty without a split', () => {
    expect(splitToParams(undefined)).toEqual({});
    expect(splitFromParams({})).toBeNull();
  });
});
