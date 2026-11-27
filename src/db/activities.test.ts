/**
 * @jest-environment node
 */
import { Feature, isFeatureOn, setFeatureOn } from '@/features/flags/feature-flags';

import {
  ActivityNameError,
  createActivity,
  deleteActivity,
  getActivitySummary,
  getOngoingActivity,
  listActivities,
  listActivitySummaries,
  setActivityDone,
  setOngoingActivity,
  updateActivity,
} from './activities.repo';
import { setSetting } from './app-settings.repo';
import { listCategories } from './categories.repo';
import { getDataVersion } from './data-version';
import { migrate } from './migrations';
import { openMemoryDatabase } from './testing/memory-db';
import {
  activityCategoryTotals,
  addTransaction,
  getTransaction,
  listTransactions,
  updateTransaction,
} from './transactions.repo';
import { TransactionSource } from './types';

function categoryId(name: string): string {
  const found = listCategories().find((category) => category.name === name);
  if (!found) throw new Error(`No category ${name}`);
  return found.id;
}

function add(amountPaise: number, category: string, activityId: string | null, occurredAt = Date.now()) {
  return addTransaction({ amountPaise, categoryId: categoryId(category), activityId, note: category, source: TransactionSource.Manual, occurredAt });
}

function newActivity(name: string) {
  return createActivity({ name, icon: 'airplane', tint: 'blue' });
}

beforeEach(() => {
  openMemoryDatabase();
});

describe('migration to activities', () => {
  it('keeps existing expenses, with no activity', () => {
    const adapter = openMemoryDatabase(2);
    const food = adapter.get<{ id: string }>("SELECT id FROM categories WHERE name = 'Food'")?.id ?? '';
    adapter.run(
      `INSERT INTO transactions (id, amount_paise, category_id, note, source, raw_text, occurred_at, created_at, updated_at)
       VALUES ('old', 50000, ?, 'Swiggy', 'sms', NULL, 1, 1, 1)`,
      [food],
    );
    migrate(adapter);
    expect(getTransaction('old')).toMatchObject({ amountPaise: 50000, source: 'sms', activityId: null, activityName: null });
  });
});

describe('activities', () => {
  it('creates, renames and blocks duplicate or reserved names', () => {
    const trip = newActivity('  Goa   Trip ');
    expect(trip).toMatchObject({ name: 'Goa Trip', done: false, budgetPaise: null });
    expect(() => newActivity('goa trip')).toThrow(ActivityNameError);
    expect(() => newActivity('none')).toThrow(ActivityNameError);
    expect(() => newActivity('   ')).toThrow(ActivityNameError);

    updateActivity(trip.id, { name: 'Goa 2026', icon: 'sun.max', tint: 'orange', budgetPaise: 2_000_000 });
    expect(listActivities()[0]).toMatchObject({ name: 'Goa 2026', icon: 'sun.max', tint: 'orange', budgetPaise: 2_000_000 });
  });

  it('rejects a bad budget', () => {
    expect(() => createActivity({ name: 'Gym', icon: 'figure.run', tint: 'green', budgetPaise: 0 })).toThrow('Invalid budget');
  });

  it('sums each activity and lists the latest used first', () => {
    const trip = newActivity('Goa Trip');
    const gym = newActivity('Fitness');
    add(50000, 'Food', trip.id, 1000);
    add(120000, 'Travel', trip.id, 3000);
    add(30000, 'Health', gym.id, 5000);
    add(9900, 'Food', null, 6000);

    expect(listActivitySummaries().map((item) => [item.name, item.totalPaise, item.count])).toEqual([
      ['Fitness', 30000, 1],
      ['Goa Trip', 170000, 2],
    ]);
    expect(getActivitySummary(trip.id)).toMatchObject({ firstAt: 1000, lastAt: 3000 });
    expect(activityCategoryTotals(trip.id).map((item) => [item.name, item.totalPaise])).toEqual([
      ['Travel', 120000],
      ['Food', 50000],
    ]);
  });

  it('marks an activity done: out of pickers, still in the summary list', () => {
    const trip = newActivity('Goa Trip');
    setOngoingActivity(trip.id);
    setActivityDone(trip.id, true);
    expect(listActivities()).toEqual([]);
    expect(listActivitySummaries({ includeDone: true })[0]).toMatchObject({ name: 'Goa Trip', done: true });
    expect(getOngoingActivity()).toBeNull();
  });

  it('deletes an activity but keeps its expenses', () => {
    const trip = newActivity('Goa Trip');
    const saved = add(50000, 'Food', trip.id);
    setOngoingActivity(trip.id);
    deleteActivity(trip.id);
    expect(listActivitySummaries({ includeDone: true })).toEqual([]);
    expect(getTransaction(saved.id)).toMatchObject({ amountPaise: 50000, activityId: null, activityName: null });
    expect(getOngoingActivity()).toBeNull();
  });
});

describe('expenses with activities', () => {
  it('lists untagged and tagged expenses together', () => {
    const trip = newActivity('Goa Trip');
    add(100, 'Food', null);
    add(200, 'Food', trip.id);
    expect(listTransactions({ limit: 10 })).toHaveLength(2);
  });

  it('filters by activity and category, and searches the activity name', () => {
    const trip = newActivity('Goa Trip');
    add(100, 'Food', trip.id);
    add(200, 'Travel', trip.id);
    add(300, 'Food', null);
    expect(listTransactions({ activityId: trip.id, limit: 10 })).toHaveLength(2);
    expect(listTransactions({ activityId: trip.id, categoryId: categoryId('Food'), limit: 10 }).map((row) => row.amountPaise)).toEqual([100]);
    expect(listTransactions({ search: 'goa', searchActivities: true, limit: 10 })).toHaveLength(2);
    expect(listTransactions({ search: 'goa', limit: 10 })).toHaveLength(0);
  });

  it('sets and clears the activity of an expense, and rejects an unknown one', () => {
    const trip = newActivity('Goa Trip');
    const saved = add(100, 'Food', null);
    const changes = { amountPaise: 100, categoryId: saved.categoryId, paymentMethodId: null, note: '', occurredAt: saved.occurredAt };
    updateTransaction(saved.id, { ...changes, activityId: trip.id });
    expect(getTransaction(saved.id)?.activityName).toBe('Goa Trip');
    updateTransaction(saved.id, { ...changes, activityId: null });
    expect(getTransaction(saved.id)?.activityId).toBeNull();
    expect(() => updateTransaction(saved.id, { ...changes, activityId: 'missing' })).toThrow('Unknown activity');
    expect(() => add(100, 'Food', 'missing')).toThrow('Unknown activity');
  });
});

describe('ongoing activity and feature flags', () => {
  it('stores the ongoing activity with its start time', () => {
    const trip = newActivity('Goa Trip');
    setOngoingActivity(trip.id, 1234);
    expect(getOngoingActivity()).toMatchObject({ activity: { name: 'Goa Trip' }, since: 1234 });
    setOngoingActivity(null);
    expect(getOngoingActivity()).toBeNull();
  });

  it('ignores a damaged ongoing value', () => {
    setSetting('activity.ongoing', 'not json');
    expect(getOngoingActivity()).toBeNull();
  });

  it('turns a feature on and off, and refreshes screens', () => {
    expect(isFeatureOn(Feature.Activities)).toBe(false);
    const before = getDataVersion();
    setFeatureOn(Feature.Activities, true);
    expect(isFeatureOn(Feature.Activities)).toBe(true);
    setFeatureOn(Feature.Activities, false);
    expect(isFeatureOn(Feature.Activities)).toBe(false);
    expect(getDataVersion()).toBe(before + 2);
  });
});
