/**
 * @jest-environment node
 */
import { archiveCategory, createCategory, listCategories } from './categories.repo';
import { deleteCategoryRule, listCategoryRules, normalizeTerm, saveCategoryRule } from './category-rules.repo';
import { getDataVersion } from './data-version';
import { openMemoryDatabase } from './testing/memory-db';
import { CategoryRuleSource } from './types';

function categoryId(name: string): string {
  const found = listCategories().find((category) => category.name === name);
  if (!found) throw new Error(`No category ${name}`);
  return found.id;
}

let now = 1_000;

beforeEach(() => {
  openMemoryDatabase();
  now = 1_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('normalizeTerm', () => {
  it('lowercases and keeps single spaces', () => {
    expect(normalizeTerm('  Looks   SALON ')).toBe('looks salon');
  });
});

describe('category rules', () => {
  it('saves a rule with its category name', () => {
    const personalCare = createCategory({ name: 'Personal Care', icon: 'scissors', tint: 'rose' });
    const rule = saveCategoryRule({ term: ' Salon ', categoryId: personalCare.id, source: CategoryRuleSource.Correction });
    expect(rule).toMatchObject({ term: 'salon', categoryId: personalCare.id, categoryName: 'Personal Care', source: 'correction' });
    expect(listCategoryRules()).toEqual([rule]);
  });

  it('keeps one rule per word; the newest category wins', () => {
    saveCategoryRule({ term: 'swiggy', categoryId: categoryId('Food'), source: CategoryRuleSource.Correction });
    now = 2_000;
    saveCategoryRule({ term: 'Swiggy', categoryId: categoryId('Fun'), source: CategoryRuleSource.Text });
    expect(listCategoryRules()).toEqual([
      expect.objectContaining({ term: 'swiggy', categoryName: 'Fun', source: 'text', createdAt: 1_000, updatedAt: 2_000 }),
    ]);
  });

  it('lists the newest rule first', () => {
    saveCategoryRule({ term: 'salon', categoryId: categoryId('Health'), source: CategoryRuleSource.Correction });
    now = 2_000;
    saveCategoryRule({ term: 'pvr', categoryId: categoryId('Fun'), source: CategoryRuleSource.Correction });
    now = 3_000;
    saveCategoryRule({ term: 'salon', categoryId: categoryId('Shopping'), source: CategoryRuleSource.Correction });
    expect(listCategoryRules().map((rule) => rule.term)).toEqual(['salon', 'pvr']);
  });

  it('does not list rules of an archived category', () => {
    saveCategoryRule({ term: 'pvr', categoryId: categoryId('Fun'), source: CategoryRuleSource.Correction });
    archiveCategory(categoryId('Fun'));
    expect(listCategoryRules()).toEqual([]);
  });

  it('rejects an empty word', () => {
    expect(() => saveCategoryRule({ term: '   ', categoryId: categoryId('Food'), source: CategoryRuleSource.Text })).toThrow('Rule word is empty.');
  });

  it('deletes a rule', () => {
    const rule = saveCategoryRule({ term: 'chai', categoryId: categoryId('Food'), source: CategoryRuleSource.Text });
    deleteCategoryRule(rule.id);
    expect(listCategoryRules()).toEqual([]);
  });

  it('bumps the data version on each change', () => {
    const before = getDataVersion();
    const rule = saveCategoryRule({ term: 'chai', categoryId: categoryId('Food'), source: CategoryRuleSource.Text });
    deleteCategoryRule(rule.id);
    expect(getDataVersion()).toBe(before + 2);
  });
});
