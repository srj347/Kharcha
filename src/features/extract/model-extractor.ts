import { generateText, Output, type LanguageModel } from 'ai';
import { z } from 'zod';

import type { ActivityHint, CategoryHint, ExtractFn, ModelExtraction, NoteExample, PaymentHint, RuleHint } from './extraction.types';
import { buildInstructions, buildPrompt, NO_ACTIVITY, NO_PAYMENT_METHOD, NO_SPLIT } from './prompt';

// What changes between kinds of input (a spoken sentence, a bank SMS). The
// schema field descriptions are part of the prompt: the model reads them as it
// fills each field.
export interface PromptSet {
  instructions: (
    categories: CategoryHint[],
    history: NoteExample[],
    activities?: ActivityHint[],
    paymentMethods?: PaymentHint[],
    withSplit?: boolean,
    rules?: RuleHint[],
  ) => string;
  prompt: (text: string) => string;
  isExpenseDescription: string;
}

export const voicePrompts: PromptSet = {
  instructions: buildInstructions,
  prompt: buildPrompt,
  isExpenseDescription: 'false only when the sentence is not about spending money',
};

// Field order matters: guided generation fills fields in this order (the
// Apple provider sends it as "x-order"), so the model reads the note and the
// amount before it judges isExpense. With isExpense first, amount accuracy on
// the eval set was 74 %; in this order it is 100 % (docs/PLAN.md §11).
function baseSchema(categoryNames: [string, ...string[]], isExpenseDescription: string) {
  return z.object({
    note: z.string().describe('merchant, person or item in 1 to 4 words, Title Case'),
    amountRupees: z.number().describe('amount spent in Indian rupees, 0 when not said'),
    amountUnsure: z.boolean().describe('true when no amount was said clearly'),
    category: z.enum(categoryNames).describe('one category name from the list'),
    categoryUnsure: z.boolean().describe('true when no category clearly fits'),
    isExpense: z.boolean().describe(isExpenseDescription),
  });
}

function activityField(activityNames: string[]) {
  const [first, ...rest] = activityNames;
  if (first === undefined) return {};
  const options: [string, ...string[]] = [first, ...rest, NO_ACTIVITY];
  return {
    activity: z.enum(options).describe(`activity name from the list when the sentence names it or clearly belongs to it, else ${NO_ACTIVITY}`),
  };
}

function paymentField(paymentNames: string[]) {
  const [first, ...rest] = paymentNames;
  if (first === undefined) return {};
  const options: [string, ...string[]] = [first, ...rest, NO_PAYMENT_METHOD];
  return {
    paymentMethod: z.enum(options).describe(`payment method from the list when the sentence says how the user paid, else ${NO_PAYMENT_METHOD}`),
  };
}

function splitFields(withSplit: boolean) {
  if (!withSplit) return {};
  return {
    splitWith: z.string().describe(`first names of the other people the cost is split with, comma separated, else ${NO_SPLIT}`),
    splitWays: z.number().describe('number of people who share the cost, the user too, 0 when not said'),
    splitIncludesMe: z.boolean().describe('true unless the sentence says the user has no share'),
  };
}

// With no activities, no payment methods and no split, the schema is exactly
// the measured one. The optional fields come last (activity, paymentMethod,
// then the split), so they cannot change how the other fields are read.
export function expenseSchema(
  categoryNames: [string, ...string[]],
  isExpenseDescription = voicePrompts.isExpenseDescription,
  activityNames: string[] = [],
  paymentNames: string[] = [],
  withSplit = false,
) {
  const base = baseSchema(categoryNames, isExpenseDescription);
  if (activityNames.length === 0 && paymentNames.length === 0 && !withSplit) return base;
  return base.extend({ ...activityField(activityNames), ...paymentField(paymentNames), ...splitFields(withSplit) });
}

// Builds an extractor for any AI SDK language model (Apple on device; a mock
// model in tests).
export function createExtractor(getModel: () => LanguageModel, prompts: PromptSet = voicePrompts): ExtractFn {
  return async (sentence, categories, examples, activities = [], paymentMethods = [], withSplit = false, rules = []) => {
    const [first, ...rest] = categories.map((category) => category.name);
    if (first === undefined) {
      throw new Error('No categories to choose from.');
    }
    const activityNames = activities.map((activity) => activity.name);
    const paymentNames = paymentMethods.map((method) => method.name);
    const result = await generateText({
      model: getModel(),
      system: prompts.instructions(categories, examples, activities, paymentMethods, withSplit, rules),
      prompt: prompts.prompt(sentence),
      output: Output.object({ schema: expenseSchema([first, ...rest], prompts.isExpenseDescription, activityNames, paymentNames, withSplit) }),
      temperature: 0,
    });
    const output: ModelExtraction = result.output;
    return output;
  };
}
