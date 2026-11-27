// What the on-device model returns for one sentence.
export interface ModelExtraction {
  isExpense: boolean;
  amountRupees: number;
  category: string;
  note: string;
  amountUnsure: boolean;
  categoryUnsure: boolean;
  // Only asked for when the user has open activities. "None" when no activity fits.
  activity?: string;
  // Only asked for when the user has saved payment methods. "None" when the
  // sentence does not say how the user paid.
  paymentMethod?: string;
  // Only asked for when the Split feature is on. splitWith is the other
  // people's names, comma separated, or "None". splitWays counts everyone who
  // shares the cost, the user too; 0 when not said.
  splitWith?: string;
  splitWays?: number;
  splitIncludesMe?: boolean;
}

export interface CategoryHint {
  id: string;
  name: string;
  description: string;
  keywords: string;
}

export interface ActivityHint {
  id: string;
  name: string;
  description: string;
}

export interface PaymentHint {
  id: string;
  name: string;
  description: string; // e.g. "credit card, HDFC Bank, Visa"
}

// A rule the user taught: a word that always picks one category.
export interface RuleHint {
  term: string; // lowercase, single spaces
  categoryId: string;
}

export interface NoteExample {
  note: string;
  categoryName: string;
}

// A split said in the same sentence as the expense: names, a head count, or
// both. With no names, the user picks the people in the split editor.
export interface SentenceSplit {
  names: string[];
  ways: number | null; // everyone who shares the cost, the user too
  includeMe: boolean;
}

export interface ExpenseDraft {
  amountPaise: number | null;
  categoryId: string | null;
  activityId: string | null;
  paymentMethodId: string | null;
  note: string;
  rawText: string;
  split?: SentenceSplit; // only when the sentence says split
}

export enum ExtractionDecision {
  // Every field is clear: save at once and offer Undo.
  AutoSave = 'auto-save',
  // Something is missing or unsure: show the confirm card.
  Confirm = 'confirm',
  // The sentence is not an expense (background talk, noise).
  Ignore = 'ignore',
}

export interface ExtractionOutcome {
  decision: ExtractionDecision;
  draft: ExpenseDraft;
}

// The model call, injected so the decision logic can be unit-tested.
export type ExtractFn = (
  sentence: string,
  categories: CategoryHint[],
  examples: NoteExample[],
  activities?: ActivityHint[],
  paymentMethods?: PaymentHint[],
  withSplit?: boolean,
  rules?: RuleHint[],
) => Promise<ModelExtraction>;
