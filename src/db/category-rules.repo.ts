import { createId } from '@/shared/utils/id';

import { bumpDataVersion } from './data-version';
import { db } from './sql-adapter';
import type { CategoryRule, CategoryRuleSource } from './types';

const SELECT_RULE = `
  SELECT r.id, r.term, r.category_id AS categoryId, c.name AS categoryName, r.source,
         r.created_at AS createdAt, r.updated_at AS updatedAt
  FROM category_rules r JOIN categories c ON c.id = r.category_id`;

// Lowercase with single spaces, so "  Salon " and "salon" are one rule.
export function normalizeTerm(term: string): string {
  return term.trim().replace(/\s+/g, ' ').toLowerCase();
}

// Rules whose category is active, newest first.
export function listCategoryRules(): CategoryRule[] {
  return db().all<CategoryRule>(`${SELECT_RULE} WHERE c.archived = 0 ORDER BY r.updated_at DESC, r.rowid DESC`);
}

export interface CategoryRuleInput {
  term: string;
  categoryId: string;
  source: CategoryRuleSource;
}

// One rule per term: a new rule for the same term replaces the old category.
export function saveCategoryRule(input: CategoryRuleInput): CategoryRule {
  const term = normalizeTerm(input.term);
  if (!term) {
    throw new Error('Rule word is empty.');
  }
  const now = Date.now();
  db().run(
    `INSERT INTO category_rules (id, term, category_id, source, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (term) DO UPDATE SET category_id = excluded.category_id, source = excluded.source, updated_at = excluded.updated_at`,
    [createId(), term, input.categoryId, input.source, now, now],
  );
  bumpDataVersion();
  const saved = db().get<CategoryRule>(`${SELECT_RULE} WHERE r.term = ?`, [term]);
  if (!saved) {
    throw new Error('Rule was not saved.');
  }
  return saved;
}

export function deleteCategoryRule(id: string): void {
  db().run('DELETE FROM category_rules WHERE id = ?', [id]);
  bumpDataVersion();
}
