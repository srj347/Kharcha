/**
 * @jest-environment node
 */
import { listCategories } from '@/db/categories.repo';
import { listCategoryRules } from '@/db/category-rules.repo';
import { openMemoryDatabase } from '@/db/testing/memory-db';

import { learnFromCorrection } from './learn-correction';

function categoryId(name: string): string {
  const found = listCategories().find((category) => category.name === name);
  if (!found) throw new Error(`No category ${name}`);
  return found.id;
}

beforeEach(() => {
  openMemoryDatabase();
});

describe('learnFromCorrection', () => {
  it('saves the note as a rule when the category changes', () => {
    learnFromCorrection(' Looks Salon ', categoryId('Other'), categoryId('Health'));
    expect(listCategoryRules()).toEqual([expect.objectContaining({ term: 'looks salon', categoryName: 'Health', source: 'correction' })]);
  });

  it('learns when the AI had no category', () => {
    learnFromCorrection('Salon', null, categoryId('Health'));
    expect(listCategoryRules().map((rule) => rule.term)).toEqual(['salon']);
  });

  it('learns nothing when the category is the same or the note is empty', () => {
    learnFromCorrection('Swiggy', categoryId('Food'), categoryId('Food'));
    learnFromCorrection('  ', categoryId('Other'), categoryId('Food'));
    expect(listCategoryRules()).toEqual([]);
  });
});
