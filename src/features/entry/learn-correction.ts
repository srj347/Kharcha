import { saveCategoryRule } from '@/db/category-rules.repo';
import { CategoryRuleSource } from '@/db/types';

// Every category change teaches the AI: the note becomes a rule, so the next
// "salon" goes to the category the user chose. There is no prompt; a wrong
// rule can be deleted in Settings › AI rules.
export function learnFromCorrection(note: string, fromCategoryId: string | null, toCategoryId: string): void {
  if (!note.trim() || fromCategoryId === toCategoryId) return;
  saveCategoryRule({ term: note, categoryId: toCategoryId, source: CategoryRuleSource.Correction });
}
