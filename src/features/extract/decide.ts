import { MAX_AMOUNT_PAISE, rupeesToPaise } from '@/shared/utils/money';

import {
  ExtractionDecision,
  type ActivityHint,
  type CategoryHint,
  type ExtractionOutcome,
  type ModelExtraction,
  type PaymentHint,
  type RuleHint,
  type SentenceSplit,
} from './extraction.types';

const MAX_NOTE_LENGTH = 60;

// A guard against a model that invents an amount: the sentence itself must
// contain a digit or a number word.
const NUMBER_WORDS =
  /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|lakhs|crore|half|k)\b/i;

export function sentenceHasNumber(sentence: string): boolean {
  return /\d/.test(sentence) || NUMBER_WORDS.test(sentence);
}

// A guard against a model that picks a payment method the sentence does not
// name (eval: 4 of 57 plain sentences, like "airtel recharge 299" → a card).
// The sentence must say a payment word, or a word of the method's name or
// description (its bank, "regalia", "gpay").
const PAYMENT_WORDS = /\b(card|cash|upi|gpay|google pay|phonepe|phone pe|paytm|bhim|account|a\/c|debit|credit|neft|imps|rtgs|net ?banking|wallet|cred)\b/i;
// Name words that are also the merchant do not count: with a co-branded card
// like "Amazon Pay ICICI", "amazon 2499" names the shop, not the card.
const IGNORED_NAME_WORDS = new Set(['card', 'bank', 'paid', 'pay', 'the', 'and', 'with', 'from', 'credit', 'debit', 'account']);

function wordsOf(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
}

export function sentenceNamesPayment(sentence: string, payment: PaymentHint, note = ''): boolean {
  if (PAYMENT_WORDS.test(sentence)) return true;
  const words = wordsOf(sentence);
  const merchant = new Set(wordsOf(note));
  const nameWords = wordsOf(`${payment.name} ${payment.description}`).filter(
    (word) => word.length >= 3 && !IGNORED_NAME_WORDS.has(word) && !merchant.has(word),
  );
  return nameWords.some((word) => words.includes(word));
}

// A guard against a model that splits a plain expense ("dinner with rahul
// 1200", "gave 300 to ramesh"): the sentence must say split, share or divide.
const SPLIT_WORDS = /\b(split|splitting|share|shared|sharing|divide|divided|ways)\b/i;
const NOT_A_NAME = new Set(['none', 'me', 'i', 'myself', 'us', 'everyone', 'all']);
const MAX_SPLIT_WAYS = 20;
const HEAD_COUNT_NUMBER = '(\\d+|two|three|four|five|six|seven|eight|nine|ten)';
// "3 ways", "five people", "between 2": the number of people, not the amount.
const HEAD_COUNT = new RegExp(`\\b${HEAD_COUNT_NUMBER}\\s+(ways?|people|persons|friends)\\b|\\b(between|among)\\s+${HEAD_COUNT_NUMBER}\\b`, 'gi');

export function withoutHeadCount(sentence: string): string {
  return sentence.replace(HEAD_COUNT, ' ');
}

// The model's split fields become a split only when the sentence says split
// and every name is in the sentence. A head count is kept only from 2 to 20.
export function readSplit(sentence: string, model: ModelExtraction): SentenceSplit | null {
  if (model.splitWith === undefined || !SPLIT_WORDS.test(sentence)) return null;
  const words = wordsOf(sentence);
  const seen = new Set<string>();
  const names = model.splitWith
    .split(/,|&|\band\b/i)
    .map((name) => name.replace(/\s+/g, ' ').trim())
    .filter((name) => {
      const key = name.toLowerCase();
      const nameWords = wordsOf(name);
      if (nameWords.length === 0 || NOT_A_NAME.has(key) || seen.has(key)) return false;
      seen.add(key);
      return nameWords.every((word) => words.includes(word));
    })
    .map((name) => name.replace(/\b[a-z]/g, (letter) => letter.toUpperCase()))
    .slice(0, MAX_SPLIT_WAYS);
  const rawWays = model.splitWays ?? 0;
  const ways = Number.isInteger(rawWays) && rawWays >= 2 && rawWays <= MAX_SPLIT_WAYS ? rawWays : null;
  if (names.length === 0 && ways === null) return null;
  return { names, ways, includeMe: model.splitIncludesMe ?? true };
}

function hasWords(words: string[], termWords: string[]): boolean {
  return termWords.length > 0 && words.some((_, start) => termWords.every((word, offset) => words[start + offset] === word));
}

// The user's rules whose word is in the sentence or the note, as whole words.
// Only the longest matching words are kept: "looks salon" beats "salon".
export function bestRules(sentence: string, note: string, rules: RuleHint[]): RuleHint[] {
  const sentenceWords = wordsOf(sentence);
  const noteWords = wordsOf(note);
  let best: RuleHint[] = [];
  let bestLength = 0;
  for (const rule of rules) {
    const termWords = wordsOf(rule.term);
    if (!hasWords(sentenceWords, termWords) && !hasWords(noteWords, termWords)) continue;
    const length = termWords.join(' ').length;
    if (length > bestLength) {
      best = [rule];
      bestLength = length;
    } else if (length === bestLength) {
      best.push(rule);
    }
  }
  return best;
}

function cleanNote(note: string): string {
  return note.replace(/\s+/g, ' ').trim().slice(0, MAX_NOTE_LENGTH);
}

// Turns the model's answer into a draft and decides what the app does next.
// Only a fully clear answer is saved without a tap.
// The activity and the payment method never block a save: a missing or
// unknown one is just none.
// A rule the user taught beats the model's category. When the longest
// matching rules name different categories, the user picks on the confirm card.
export function decideExtraction(
  sentence: string,
  model: ModelExtraction,
  categories: CategoryHint[],
  activities: ActivityHint[] = [],
  paymentMethods: PaymentHint[] = [],
  rules: RuleHint[] = [],
): ExtractionOutcome {
  const activeRules = rules.filter((rule) => categories.some((item) => item.id === rule.categoryId));
  const ruleCategoryIds = new Set(bestRules(sentence, model.note, activeRules).map((rule) => rule.categoryId));
  const ruleConflict = ruleCategoryIds.size > 1;
  const ruleCategory = ruleCategoryIds.size === 1 ? (categories.find((item) => ruleCategoryIds.has(item.id)) ?? null) : null;
  const modelCategory = categories.find((item) => item.name.toLowerCase() === model.category.trim().toLowerCase()) ?? null;
  const category = ruleCategory ?? modelCategory;
  const activityName = model.activity?.trim().toLowerCase();
  const activity = activityName ? (activities.find((item) => item.name.toLowerCase() === activityName) ?? null) : null;
  const paymentName = model.paymentMethod?.trim().toLowerCase();
  const picked = paymentName ? (paymentMethods.find((item) => item.name.toLowerCase() === paymentName) ?? null) : null;
  const payment = picked && sentenceNamesPayment(sentence, picked, model.note) ? picked : null;
  const split = readSplit(sentence, model);
  // In "cab split 3 ways" the only number is the head count, so it is never
  // the amount.
  const amountText = split ? withoutHeadCount(sentence) : sentence;
  const headCountAsAmount = split !== null && !sentenceHasNumber(amountText) && model.amountRupees === split.ways;
  const paise = Number.isFinite(model.amountRupees) && !headCountAsAmount ? rupeesToPaise(model.amountRupees) : 0;
  const amountPaise = paise > 0 && paise <= MAX_AMOUNT_PAISE ? paise : null;

  const draft = {
    amountPaise,
    categoryId: category?.id ?? null,
    activityId: activity?.id ?? null,
    paymentMethodId: payment?.id ?? null,
    note: cleanNote(model.note),
    rawText: sentence.trim(),
    ...(split ? { split } : {}),
  };

  // A split is about money even when the model doubts it (eval: "cab split 3
  // ways" came back as not an expense), so the user checks it instead.
  if (!model.isExpense) {
    return { decision: split ? ExtractionDecision.Confirm : ExtractionDecision.Ignore, draft };
  }

  const clear =
    amountPaise !== null &&
    category !== null &&
    !ruleConflict &&
    !model.amountUnsure &&
    (ruleCategory !== null || !model.categoryUnsure) &&
    sentenceHasNumber(amountText);

  return { decision: clear ? ExtractionDecision.AutoSave : ExtractionDecision.Confirm, draft };
}

// When the model is not available, the transcript still becomes a draft the
// user can finish on the confirm card.
export function fallbackOutcome(sentence: string): ExtractionOutcome {
  return {
    decision: ExtractionDecision.Confirm,
    draft: { amountPaise: null, categoryId: null, activityId: null, paymentMethodId: null, note: cleanNote(sentence), rawText: sentence.trim() },
  };
}
