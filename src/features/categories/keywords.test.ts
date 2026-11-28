import { keywordList, MAX_KEYWORDS_PER_CATEGORY } from '@/features/extract/prompt';

import { addKeywords, joinKeywords, MAX_KEYWORD_LENGTH } from './keywords';

describe('addKeywords', () => {
  it('adds one trimmed word', () => {
    expect(addKeywords([], '  Lakme  ')).toEqual(['Lakme']);
  });

  it('splits pasted text on commas and drops empty pieces', () => {
    expect(addKeywords(['salon'], 'lakme, , looks,naturals,')).toEqual(['salon', 'lakme', 'looks', 'naturals']);
  });

  it('skips repeats in any case', () => {
    expect(addKeywords(['Swiggy'], 'swiggy, ZOMATO, zomato')).toEqual(['Swiggy', 'ZOMATO']);
  });

  it('joins inner spaces and cuts long words', () => {
    expect(addKeywords([], 'big   bazaar')).toEqual(['big bazaar']);
    expect(addKeywords([], 'x'.repeat(50))[0]).toHaveLength(MAX_KEYWORD_LENGTH);
  });

  it('stops at the limit', () => {
    const full = Array.from({ length: MAX_KEYWORDS_PER_CATEGORY - 1 }, (_, index) => `w${index}`);
    expect(addKeywords(full, 'a, b, c')).toHaveLength(MAX_KEYWORDS_PER_CATEGORY);
  });

  it('keeps a longer old list as it is', () => {
    const old = Array.from({ length: MAX_KEYWORDS_PER_CATEGORY + 3 }, (_, index) => `w${index}`);
    expect(addKeywords(old, 'new')).toEqual(old);
  });

  it('round-trips through the saved text', () => {
    const list = addKeywords([], 'swiggy, big bazaar, chai');
    expect(keywordList(joinKeywords(list))).toEqual(list);
  });
});
