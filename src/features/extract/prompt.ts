import type { ActivityHint, CategoryHint, NoteExample, PaymentHint, RuleHint } from './extraction.types';

export const MAX_KEYWORDS_PER_CATEGORY = 12;
// The newest rules only, so the prompt stays inside the model's 4,096-token
// context. The code check in decide.ts still uses every rule.
export const MAX_RULES_IN_PROMPT = 30;

// Fixed examples that teach Indian amount words and the note style. They use
// only default category names; examples for unknown names are dropped.
const FIXED_EXAMPLES: { sentence: string; json: string; needs: string[] }[] = [
  { sentence: 'spent 500 on swiggy', needs: ['Food'], json: '{"note":"Swiggy","amountRupees":500,"amountUnsure":false,"category":"Food","categoryUnsure":false,"isExpense":true}' },
  { sentence: 'uber back home 240', needs: ['Travel'], json: '{"note":"Uber Home","amountRupees":240,"amountUnsure":false,"category":"Travel","categoryUnsure":false,"isExpense":true}' },
  { sentence: 'paid 2k for electricity bill', needs: ['Bills'], json: '{"note":"Electricity Bill","amountRupees":2000,"amountUnsure":false,"category":"Bills","categoryUnsure":false,"isExpense":true}' },
  { sentence: 'one and a half lakh for the bike', needs: ['Shopping'], json: '{"note":"Bike","amountRupees":150000,"amountUnsure":false,"category":"Shopping","categoryUnsure":false,"isExpense":true}' },
  { sentence: 'five hundred rupees groceries from blinkit', needs: ['Groceries'], json: '{"note":"Blinkit","amountRupees":500,"amountUnsure":false,"category":"Groceries","categoryUnsure":false,"isExpense":true}' },
  { sentence: 'chai 20', needs: ['Food'], json: '{"note":"Chai","amountRupees":20,"amountUnsure":false,"category":"Food","categoryUnsure":false,"isExpense":true}' },
  { sentence: 'rs 1,299 myntra shoes', needs: ['Shopping'], json: '{"note":"Myntra Shoes","amountRupees":1299,"amountUnsure":false,"category":"Shopping","categoryUnsure":false,"isExpense":true}' },
  { sentence: 'bought medicines', needs: ['Health'], json: '{"note":"Medicines","amountRupees":0,"amountUnsure":true,"category":"Health","categoryUnsure":false,"isExpense":true}' },
  { sentence: 'gave 300 to ramesh', needs: ['Other'], json: '{"note":"Ramesh","amountRupees":300,"amountUnsure":false,"category":"Other","categoryUnsure":true,"isExpense":true}' },
  { sentence: 'hey are you coming tonight', needs: ['Other'], json: '{"note":"","amountRupees":0,"amountUnsure":true,"category":"Other","categoryUnsure":true,"isExpense":false}' },
];

// The comma separated keywords as a list. The category editor shows the same list.
export function keywordList(keywords: string): string[] {
  return keywords
    .split(',')
    .map((word) => word.trim())
    .filter(Boolean);
}

export function describeCategory(category: CategoryHint): string {
  const keywords = keywordList(category.keywords).slice(0, MAX_KEYWORDS_PER_CATEGORY);
  // A description can have line breaks; one line keeps the list readable.
  const text = category.description.replace(/\s+/g, ' ').trim();
  const description = text ? `: ${text}` : '';
  const examples = keywords.length > 0 ? ` (for example ${keywords.join(', ')})` : '';
  return `- ${category.name}${description}${examples}`;
}

export const NO_ACTIVITY = 'None';

export function describeActivity(activity: ActivityHint): string {
  return activity.description ? `- ${activity.name}: ${activity.description}` : `- ${activity.name}`;
}

// Only sent when the user has open activities, so the prompt without them
// stays the one measured in docs/PLAN.md §11.
export function activitySection(activities: ActivityHint[]): string[] {
  if (activities.length === 0) return [];
  return [
    '',
    'Activities (a trip, an event or a goal that the user spends on across categories):',
    ...activities.map(describeActivity),
    `- activity is one name from this list, or "${NO_ACTIVITY}".`,
    `- Choose an activity only when the sentence names it or clearly belongs to it. Otherwise use "${NO_ACTIVITY}".`,
  ];
}

export const NO_PAYMENT_METHOD = 'None';

export function describePaymentMethod(method: PaymentHint): string {
  return method.description ? `- ${method.name}: ${method.description}` : `- ${method.name}`;
}

// Only sent when the user has saved payment methods, so the prompt without
// them stays the measured one.
export function paymentSection(methods: PaymentHint[]): string[] {
  if (methods.length === 0) return [];
  return [
    '',
    'Payment methods (how the user paid):',
    ...methods.map(describePaymentMethod),
    `- paymentMethod is one name from this list, or "${NO_PAYMENT_METHOD}".`,
    `- Choose a payment method only when the sentence says how the user paid, by its name, its bank or its kind (like "with HDFC card", "by UPI", "in cash"). Otherwise use "${NO_PAYMENT_METHOD}".`,
    `- When the sentence names only a kind, like "card", and more than one method of that kind fits, use "${NO_PAYMENT_METHOD}".`,
  ];
}

// Only sent when a description says what does not belong ("Not gym, that is
// Health"), so the prompt for the default categories stays the measured one.
export function exclusionRule(categories: CategoryHint[]): string[] {
  return categories.some((category) => /\bnot\b/i.test(category.description))
    ? ['- A category description can say what does not belong to it ("Not ..."). Follow it.']
    : [];
}

// The words the user taught (Settings › AI rules), newest first. Only sent
// when the user has rules, so the prompt without them stays the measured one.
export function ruleSection(rules: RuleHint[], categories: CategoryHint[]): string[] {
  const names = new Map(categories.map((category) => [category.id, category.name]));
  const lines = rules
    .flatMap((rule) => {
      const name = names.get(rule.categoryId);
      return name ? [`- ${rule.term} → ${name}`] : [];
    })
    .slice(0, MAX_RULES_IN_PROMPT);
  if (lines.length === 0) return [];
  // "all of its words": with "zepto cafe → Food", the first wording also put
  // "zepto 650" in Food (corrections eval, docs/PLAN.md §5e).
  return ['', "The user's rules (words → category). Use a rule's category only when the sentence has all of its words:", ...lines];
}

export const NO_SPLIT = 'None';

// Only sent when the Split feature is on, so the prompt without it stays the
// measured one.
export function splitSection(withSplit: boolean): string[] {
  if (!withSplit) return [];
  return [
    '',
    'Splitting (the user shares the cost with other people):',
    `- splitWith is the first names of the other people the cost is split with, separated by commas, like "Rahul, Amit". Use "${NO_SPLIT}" unless the sentence says split, share or divide.`,
    '- splitWays is how many people share the cost in all, the user too, like 3 for "split 3 ways". Use 0 when no number of people is said.',
    '- The number of people is never the amount. "cab split 3 ways" is an expense with no amount.',
    '- splitIncludesMe is true, unless the sentence says the user has no share, like "I did not eat".',
  ];
}

export function buildInstructions(
  categories: CategoryHint[],
  history: NoteExample[],
  activities: ActivityHint[] = [],
  paymentMethods: PaymentHint[] = [],
  withSplit = false,
  rules: RuleHint[] = [],
): string {
  const names = new Set(categories.map((category) => category.name));
  const examples = FIXED_EXAMPLES.filter((example) => example.needs.every((name) => names.has(name)));
  const userHistory = history.filter((item) => names.has(item.categoryName));

  const sections = [
    'You turn one short sentence, spoken by a user in India, into one expense record.',
    'Rules:',
    '- Amounts are Indian rupees. "k" means thousand. "lakh" means 100000. "crore" means 10000000. Read number words as numbers.',
    '- amountRupees is the amount spent, as a number. Use 0 and set amountUnsure to true when no amount is said.',
    '- category must be exactly one name from the category list.',
    "- Prefer the user's own past entries, then the category descriptions and examples.",
    '- note names the merchant, person or item in 1 to 4 words, in Title Case. Leave out the amount and words like spent, paid, bought, for, on.',
    '- Set categoryUnsure to true when no category clearly fits.',
    '- A merchant, item or person followed by a number (like "blinkit 650" or "chai 20") is an expense of that amount.',
    '- Set isExpense to false only when the sentence is not about spending money at all.',
    ...exclusionRule(categories),
    '',
    'Categories:',
    ...categories.map(describeCategory),
    // Payment methods before activities: in the other order, the activity
    // eval dropped from 28/28 to 26/28 (docs/PLAN.md §5c).
    ...paymentSection(paymentMethods),
    ...activitySection(activities),
    ...splitSection(withSplit),
    ...ruleSection(rules, categories),
  ];

  if (userHistory.length > 0) {
    sections.push('', "The user's past entries (note → category):", ...userHistory.map((item) => `- ${item.note} → ${item.categoryName}`));
  }

  if (examples.length > 0) {
    sections.push('', 'Examples:', ...examples.map((example) => `Sentence: "${example.sentence}"\nRecord: ${example.json}`));
  }

  return sections.join('\n');
}

export function buildPrompt(sentence: string): string {
  return `Sentence: "${sentence.trim()}"\nRecord:`;
}
