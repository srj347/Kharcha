import { listCategories } from '@/db/categories.repo';
import { listCategoryRules } from '@/db/category-rules.repo';
import { recentNoteExamples } from '@/db/transactions.repo';
import { activityHints, ongoingActivityIdAt } from '@/features/activities/activity-hints';
import { Feature, isFeatureOn } from '@/features/flags/feature-flags';
import { paymentHints, withDefaultPaymentMethod } from '@/features/payments/payment-hints';

import { decideExtraction, fallbackOutcome } from './decide';
import type { CategoryHint, ExtractFn, ExtractionOutcome, RuleHint } from './extraction.types';

const HISTORY_EXAMPLES = 20;

export function categoryHints(): CategoryHint[] {
  return listCategories().map(({ id, name, description, keywords }) => ({ id, name, description, keywords }));
}

export function ruleHints(): RuleHint[] {
  return listCategoryRules().map(({ term, categoryId }) => ({ term, categoryId }));
}

// One sentence in, one decision out. Any model failure becomes the confirm
// card with the sentence as the note, so the user never loses what they said.
// An activity the sentence names wins; otherwise the ongoing activity applies.
// A payment method the sentence names wins; otherwise the default applies.
// With the Split feature on, the model also reads a split ("split with Rahul").
// A rule the user taught ("salon" → Personal Care) beats the model's category.
export async function runExtraction(sentence: string, extract: ExtractFn): Promise<ExtractionOutcome> {
  const hints = categoryHints();
  const activities = activityHints();
  const payments = paymentHints();
  const withSplit = isFeatureOn(Feature.Split);
  const rules = ruleHints();
  let outcome: ExtractionOutcome;
  try {
    const model = await extract(sentence, hints, recentNoteExamples(HISTORY_EXAMPLES), activities, payments, withSplit, rules);
    outcome = decideExtraction(sentence, model, hints, activities, payments, rules);
  } catch (error: unknown) {
    console.warn('[extract] model failed, falling back to the confirm card', error);
    outcome = fallbackOutcome(sentence);
  }
  const activityId = outcome.draft.activityId ?? ongoingActivityIdAt(Date.now());
  const paymentMethodId = withDefaultPaymentMethod(outcome.draft.paymentMethodId);
  return { ...outcome, draft: { ...outcome.draft, activityId, paymentMethodId } };
}
