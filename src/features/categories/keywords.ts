import { MAX_KEYWORDS_PER_CATEGORY } from '@/features/extract/prompt';

export const MAX_KEYWORD_LENGTH = 30;

// Adds typed or pasted text to the keyword list. A comma splits the text into
// several words, so no keyword ever holds a comma (the database keeps one
// comma-separated string). Repeats, in any case, are skipped. Adding stops at
// the AI's limit; a list that is already longer (from old data) is kept.
export function addKeywords(list: readonly string[], text: string): string[] {
  const next = [...list];
  for (const piece of text.split(',')) {
    const word = piece.trim().replace(/\s+/g, ' ').slice(0, MAX_KEYWORD_LENGTH);
    if (!word) continue;
    if (next.length >= MAX_KEYWORDS_PER_CATEGORY) break;
    if (next.some((saved) => saved.toLowerCase() === word.toLowerCase())) continue;
    next.push(word);
  }
  return next;
}

export function joinKeywords(list: readonly string[]): string {
  return list.join(',');
}
