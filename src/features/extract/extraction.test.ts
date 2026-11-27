/**
 * @jest-environment node
 */
import { createActivity, setActivityDone, setOngoingActivity } from '@/db/activities.repo';
import { createCategory, listCategories } from '@/db/categories.repo';
import { saveCategoryRule } from '@/db/category-rules.repo';
import { createPaymentMethod, listPaymentMethods, setDefaultPaymentMethodId } from '@/db/payment-methods.repo';
import { openMemoryDatabase } from '@/db/testing/memory-db';
import { addTransaction } from '@/db/transactions.repo';
import { CardNetwork, CategoryRuleSource, PaymentKind, TransactionSource } from '@/db/types';
import { Feature, setFeatureOn } from '@/features/flags/feature-flags';

import paymentSamples from '../../../tools/eval/payments.json';

import { bestRules, decideExtraction, readSplit, sentenceHasNumber, sentenceNamesPayment, withoutHeadCount } from './decide';
import { ExtractionDecision, type ExtractFn, type ModelExtraction } from './extraction.types';
import { buildInstructions, buildPrompt, MAX_RULES_IN_PROMPT } from './prompt';
import { runExtraction } from './run-extraction';

function model(overrides: Partial<ModelExtraction> = {}): ModelExtraction {
  return { isExpense: true, amountRupees: 500, category: 'Food', note: 'Swiggy', amountUnsure: false, categoryUnsure: false, ...overrides };
}

const hints = [
  { id: 'food', name: 'Food', description: 'restaurants', keywords: 'swiggy,zomato' },
  { id: 'travel', name: 'Travel', description: 'cabs', keywords: 'uber' },
];

describe('decideExtraction', () => {
  it('auto-saves a clear answer', () => {
    const outcome = decideExtraction('spent 500 on swiggy', model(), hints);
    expect(outcome).toEqual({
      decision: ExtractionDecision.AutoSave,
      draft: { amountPaise: 50000, categoryId: 'food', activityId: null, paymentMethodId: null, note: 'Swiggy', rawText: 'spent 500 on swiggy' },
    });
  });

  it('matches the category name without case', () => {
    expect(decideExtraction('uber 240', model({ category: 'travel' }), hints).draft.categoryId).toBe('travel');
  });

  it('asks when the model is unsure of the amount or category', () => {
    expect(decideExtraction('bought medicines', model({ amountUnsure: true }), hints).decision).toBe(ExtractionDecision.Confirm);
    expect(decideExtraction('gave 300 to ramesh', model({ categoryUnsure: true }), hints).decision).toBe(ExtractionDecision.Confirm);
  });

  it('asks when the sentence has no number, even if the model invents one', () => {
    const outcome = decideExtraction('bought medicines', model({ amountRupees: 200 }), hints);
    expect(outcome.decision).toBe(ExtractionDecision.Confirm);
    expect(outcome.draft.amountPaise).toBe(20000);
  });

  it('asks when the amount is zero or the category is unknown', () => {
    expect(decideExtraction('spent 0', model({ amountRupees: 0 }), hints).decision).toBe(ExtractionDecision.Confirm);
    expect(decideExtraction('spent 500', model({ category: 'Pets' }), hints)).toMatchObject({
      decision: ExtractionDecision.Confirm,
      draft: { categoryId: null },
    });
  });

  it('ignores sentences that are not expenses', () => {
    expect(decideExtraction('are you coming tonight', model({ isExpense: false }), hints).decision).toBe(ExtractionDecision.Ignore);
  });

  it('keeps paise and trims long notes', () => {
    const outcome = decideExtraction('chai 12.5', model({ amountRupees: 12.5, note: `  ${'x'.repeat(80)} ` }), hints);
    expect(outcome.draft.amountPaise).toBe(1250);
    expect(outcome.draft.note).toHaveLength(60);
  });
});

describe('user rules', () => {
  const ruleHints = [...hints, { id: 'care', name: 'Personal Care', description: '', keywords: '' }];
  const salon = { term: 'salon', categoryId: 'care' };

  it('beats the model category and saves even when the model is unsure', () => {
    const outcome = decideExtraction('spent 300 on salon', model({ category: 'Food', categoryUnsure: true, note: 'Salon' }), ruleHints, [], [], [salon]);
    expect(outcome).toMatchObject({ decision: ExtractionDecision.AutoSave, draft: { categoryId: 'care' } });
  });

  it('matches whole words in the sentence or the note only', () => {
    expect(bestRules('mysalon 300', 'Mysalon', [salon])).toEqual([]);
    expect(bestRules('300 at the salons', 'Salons', [salon])).toEqual([]);
    expect(bestRules('300 haircut', 'Looks Salon', [salon])).toEqual([salon]);
    expect(bestRules('SALON, 300', '', [salon])).toEqual([salon]);
  });

  it('needs every word of a longer rule, in order', () => {
    const uberHome = { term: 'uber home', categoryId: 'travel' };
    expect(bestRules('uber back home 240', 'Uber', [uberHome])).toEqual([]);
    expect(bestRules('uber back home 240', 'Uber Home', [uberHome])).toEqual([uberHome]);
  });

  it('takes the longest matching rule', () => {
    const looksSalon = { term: 'looks salon', categoryId: 'food' };
    expect(bestRules('300 at looks salon', 'Looks Salon', [salon, looksSalon])).toEqual([looksSalon]);
  });

  it('asks on the confirm card when two equal rules disagree', () => {
    const pizza = { term: 'pizza', categoryId: 'travel' };
    const outcome = decideExtraction('salon pizza 300', model({ note: 'Salon Pizza' }), ruleHints, [], [], [salon, pizza]);
    expect(outcome).toMatchObject({ decision: ExtractionDecision.Confirm, draft: { categoryId: 'food' } });
  });

  it('ignores a rule whose category is not in the list', () => {
    const outcome = decideExtraction('salon 300', model({ note: 'Salon' }), hints, [], [], [salon]);
    expect(outcome).toMatchObject({ decision: ExtractionDecision.AutoSave, draft: { categoryId: 'food' } });
  });

  it('keeps the other checks: no number in the sentence still asks', () => {
    const outcome = decideExtraction('went to the salon', model({ note: 'Salon', amountRupees: 300 }), ruleHints, [], [], [salon]);
    expect(outcome).toMatchObject({ decision: ExtractionDecision.Confirm, draft: { categoryId: 'care' } });
  });

  it('is used by runExtraction from the saved rules, in the prompt and in the check', async () => {
    openMemoryDatabase();
    const care = createCategory({ name: 'Personal Care', icon: 'scissors', tint: 'rose' });
    saveCategoryRule({ term: 'Salon', categoryId: care.id, source: CategoryRuleSource.Correction });
    const extract = jest
      .fn<ReturnType<ExtractFn>, Parameters<ExtractFn>>()
      .mockResolvedValue(model({ category: 'Other', categoryUnsure: true, note: 'Salon', amountRupees: 300 }));
    const outcome = await runExtraction('spent 300 on salon', extract);
    expect(extract.mock.calls[0][6]).toEqual([{ term: 'salon', categoryId: care.id }]);
    expect(outcome).toMatchObject({ decision: ExtractionDecision.AutoSave, draft: { categoryId: care.id, amountPaise: 30000 } });
  });
});

describe('sentenceHasNumber', () => {
  it.each(['spent 500', 'five hundred on lunch', '2k on shoes', 'one and a half lakh', 'rs 1,299'])('finds a number in %p', (text) => {
    expect(sentenceHasNumber(text)).toBe(true);
  });

  it.each(['bought medicines', 'swiggy order', 'kick off'])('finds no number in %p', (text) => {
    expect(sentenceHasNumber(text)).toBe(false);
  });
});

describe('prompt', () => {
  it('lists every category with its description and keywords', () => {
    const text = buildInstructions(hints, []);
    expect(text).toContain('- Food: restaurants (for example swiggy, zomato)');
    expect(text).toContain('- Travel: cabs (for example uber)');
  });

  it('adds user history only for categories that still exist', () => {
    const text = buildInstructions(hints, [
      { note: 'Rapido', categoryName: 'Travel' },
      { note: 'Vet', categoryName: 'Pets' },
    ]);
    expect(text).toContain('- Rapido → Travel');
    expect(text).not.toContain('Vet');
  });

  it('keeps only examples whose categories exist', () => {
    const text = buildInstructions(hints, []);
    expect(text).toContain('spent 500 on swiggy');
    expect(text).not.toContain('electricity bill');
  });

  it('wraps the sentence', () => {
    expect(buildPrompt('  chai 20 ')).toBe('Sentence: "chai 20"\nRecord:');
  });

  it('puts a description with line breaks on one line', () => {
    const text = buildInstructions([{ ...hints[0], description: 'restaurants,\n  cafes ' }], []);
    expect(text).toContain('- Food: restaurants, cafes (for example');
  });

  it('adds the "Not ..." rule only when a description has one', () => {
    expect(buildInstructions(hints, [])).not.toContain('does not belong');
    const withNot = [...hints, { id: 'care', name: 'Personal Care', description: 'salon, spa. Not gym, that is Health.', keywords: '' }];
    expect(buildInstructions(withNot, [])).toContain('does not belong to it ("Not ..."). Follow it.');
  });

  it('adds the user rules by category name, before past entries, and only when there are rules', () => {
    expect(buildInstructions(hints, [], [], [], false, [])).toBe(buildInstructions(hints, []));
    const text = buildInstructions(
      hints,
      [{ note: 'Rapido', categoryName: 'Travel' }],
      [],
      [],
      false,
      [
        { term: 'zepto cafe', categoryId: 'food' },
        { term: 'vet', categoryId: 'pets' },
      ],
    );
    expect(text).toContain("The user's rules (words → category). Use a rule's category only when the sentence has all of its words:\n- zepto cafe → Food\n");
    expect(text).not.toContain('vet →');
    expect(text.indexOf('zepto cafe → Food')).toBeLessThan(text.indexOf('Rapido → Travel'));
  });

  it(`sends at most ${MAX_RULES_IN_PROMPT} rules, the first ones given`, () => {
    const rules = Array.from({ length: MAX_RULES_IN_PROMPT + 5 }, (_, index) => ({ term: `word${index}`, categoryId: 'food' }));
    const text = buildInstructions(hints, [], [], [], false, rules);
    expect(text).toContain(`- word${MAX_RULES_IN_PROMPT - 1} → Food`);
    expect(text).not.toContain(`- word${MAX_RULES_IN_PROMPT} → Food`);
  });
});

describe('runExtraction', () => {
  beforeEach(() => {
    openMemoryDatabase();
  });

  it('passes real categories and user history to the model', async () => {
    const food = listCategories().find((category) => category.name === 'Food');
    addTransaction({ amountPaise: 100, categoryId: food?.id ?? '', note: 'Swiggy', source: TransactionSource.Manual });
    const extract = jest.fn<ReturnType<ExtractFn>, Parameters<ExtractFn>>().mockResolvedValue(model());

    const outcome = await runExtraction('spent 500 on swiggy', extract);

    const [, passedHints, passedExamples] = extract.mock.calls[0];
    expect(passedHints.map((hint) => hint.name)).toContain('Groceries');
    expect(passedExamples).toEqual([{ note: 'Swiggy', categoryName: 'Food' }]);
    expect(outcome.decision).toBe(ExtractionDecision.AutoSave);
    expect(outcome.draft.categoryId).toBe(food?.id);
  });

  it('falls back to the confirm card when the model fails', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const outcome = await runExtraction('spent 500 on swiggy', () => Promise.reject(new Error('Generation error')));
    expect(outcome).toEqual({
      decision: ExtractionDecision.Confirm,
      draft: { amountPaise: null, categoryId: null, activityId: null, paymentMethodId: null, note: 'spent 500 on swiggy', rawText: 'spent 500 on swiggy' },
    });
    warn.mockRestore();
  });
});

describe('activities', () => {
  const activities = [{ id: 'goa', name: 'Goa Trip', description: 'beach holiday' }];

  it('takes the activity the model names, and never lets it block a save', () => {
    expect(decideExtraction('goa lunch 800', model({ activity: 'goa trip' }), hints, activities)).toMatchObject({
      decision: ExtractionDecision.AutoSave,
      draft: { activityId: 'goa' },
    });
    expect(decideExtraction('chai 20', model({ activity: 'None' }), hints, activities)).toMatchObject({
      decision: ExtractionDecision.AutoSave,
      draft: { activityId: null },
    });
    expect(decideExtraction('chai 20', model({ activity: 'Unknown' }), hints, activities).draft.activityId).toBeNull();
  });

  it('adds the activity list to the prompt only when there are activities', () => {
    expect(buildInstructions(hints, [])).not.toContain('Activities');
    const text = buildInstructions(hints, [], activities);
    expect(text).toContain('- Goa Trip: beach holiday');
    expect(text).toContain('"None"');
  });

  describe('runExtraction', () => {
    beforeEach(() => {
      openMemoryDatabase();
    });

    function mockExtract(answer: ModelExtraction) {
      return jest.fn<ReturnType<ExtractFn>, Parameters<ExtractFn>>().mockResolvedValue(answer);
    }

    it('sends no activities while the feature is off', async () => {
      createActivity({ name: 'Goa Trip', icon: 'airplane', tint: 'blue' });
      const extract = mockExtract(model());
      const outcome = await runExtraction('spent 500 on swiggy', extract);
      expect(extract.mock.calls[0][3]).toEqual([]);
      expect(outcome.draft.activityId).toBeNull();
    });

    it('sends open activities and keeps the one the model picks', async () => {
      setFeatureOn(Feature.Activities, true);
      const trip = createActivity({ name: 'Goa Trip', icon: 'airplane', tint: 'blue', description: 'beach holiday' });
      const old = createActivity({ name: 'Diwali', icon: 'sparkles', tint: 'orange' });
      setActivityDone(old.id, true);
      const extract = mockExtract(model({ activity: 'Goa Trip' }));

      const outcome = await runExtraction('goa lunch 800', extract);

      expect(extract.mock.calls[0][3]).toEqual([{ id: trip.id, name: 'Goa Trip', description: 'beach holiday' }]);
      expect(outcome.draft.activityId).toBe(trip.id);
    });

    it('uses the ongoing activity when the model picks none, also when the model fails', async () => {
      setFeatureOn(Feature.Activities, true);
      const trip = createActivity({ name: 'Goa Trip', icon: 'airplane', tint: 'blue' });
      setOngoingActivity(trip.id, Date.now() - 1000);

      expect((await runExtraction('chai 20', mockExtract(model({ activity: 'None' })))).draft.activityId).toBe(trip.id);

      const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      const failed = await runExtraction('chai 20', () => Promise.reject(new Error('busy')));
      expect(failed.draft.activityId).toBe(trip.id);
      warn.mockRestore();
    });
  });
});

describe('payment methods', () => {
  const payments = [
    { id: 'hdfc', name: 'HDFC Regalia', description: 'credit card, HDFC Bank, Visa' },
    { id: 'cash', name: 'Cash', description: 'paid in cash' },
  ];

  it('takes the method the model names, and never lets it block a save', () => {
    expect(decideExtraction('500 swiggy hdfc card', model({ paymentMethod: 'hdfc regalia' }), hints, [], payments)).toMatchObject({
      decision: ExtractionDecision.AutoSave,
      draft: { paymentMethodId: 'hdfc' },
    });
    expect(decideExtraction('chai 20', model({ paymentMethod: 'None' }), hints, [], payments).draft.paymentMethodId).toBeNull();
    expect(decideExtraction('chai 20', model({ paymentMethod: 'Amex' }), hints, [], payments).decision).toBe(ExtractionDecision.AutoSave);
  });

  it('drops a method the sentence does not name (eval false positives)', () => {
    const axis = { id: 'axis', name: 'Axis Ace', description: 'credit card, Axis Bank, Visa' };
    const gpay = { id: 'gpay', name: 'GPay', description: 'upi, GPay' };
    const all = [...payments, axis, gpay];
    const pick = (sentence: string, name: string) => decideExtraction(sentence, model({ paymentMethod: name }), hints, [], all).draft.paymentMethodId;
    expect(pick('medicines 340 from apollo', 'Cash')).toBeNull();
    expect(pick('airtel recharge 299', 'Axis Ace')).toBeNull();
    expect(pick('pharmeasy 760', 'GPay')).toBeNull();
    expect(pick('three fifty on uber', 'HDFC Regalia')).toBeNull();
    expect(pick('petrol 2000 on regalia', 'HDFC Regalia')).toBe('hdfc');
    expect(pick('zomato 650 on hdfc', 'HDFC Regalia')).toBe('hdfc');
    expect(pick('bought shoes for 3k on axis', 'Axis Ace')).toBe('axis');
    expect(pick('uber 340 paid with google pay', 'GPay')).toBe('gpay');
    expect(pick('auto 60 cash', 'Cash')).toBe('cash');
    expect(pick('rent 15000 from icici account', 'Axis Ace')).toBe('axis');
  });

  it('does not take a co-branded card from the merchant name alone', () => {
    const amazonCard = { id: 'apay', name: 'Amazon Pay ICICI', description: 'credit card, ICICI Bank, Visa' };
    const pick = (sentence: string, note: string) =>
      decideExtraction(sentence, model({ note, paymentMethod: 'Amazon Pay ICICI' }), hints, [], [amazonCard]).draft.paymentMethodId;
    expect(pick('amazon 2499', 'Amazon')).toBeNull();
    expect(pick('amazon 2499 on amazon pay card', 'Amazon')).toBe('apay');
    expect(pick('shoes 2499 on icici', 'Shoes')).toBe('apay');
  });

  it('keeps every right answer of the payment eval set', () => {
    // The same sample methods as tools/eval/build-instructions.js.
    const evalMethods = [
      { id: 'p1', name: 'HDFC Regalia', description: 'credit card, HDFC Bank, Visa' },
      { id: 'p2', name: 'Axis Ace', description: 'credit card, Axis Bank, Visa' },
      { id: 'p3', name: 'SBI Debit', description: 'debit card, SBI, RuPay' },
      { id: 'p4', name: 'ICICI Savings', description: 'bank account, ICICI Bank' },
      { id: 'p5', name: 'GPay', description: 'upi, GPay' },
      { id: 'p6', name: 'Cash', description: 'paid in cash' },
    ];
    const named = (paymentSamples as { sentence: string; payment?: string }[]).filter((sample) => sample.payment);
    expect(named.length).toBeGreaterThan(15);
    named.forEach((sample) => {
      const method = evalMethods.find((item) => item.name === sample.payment);
      expect(method && sentenceNamesPayment(sample.sentence, method)).toBe(true);
    });
  });

  it('adds the payment list to the prompt only when there are methods', () => {
    expect(buildInstructions(hints, [])).not.toContain('Payment methods');
    const text = buildInstructions(hints, [], [], payments);
    expect(text).toContain('- HDFC Regalia: credit card, HDFC Bank, Visa');
    expect(text).toContain('paymentMethod is one name from this list');
  });

  describe('runExtraction', () => {
    beforeEach(() => {
      openMemoryDatabase();
    });

    function mockExtract(answer: ModelExtraction) {
      return jest.fn<ReturnType<ExtractFn>, Parameters<ExtractFn>>().mockResolvedValue(answer);
    }

    it('sends no methods while only Cash exists, so the prompt stays the measured one', async () => {
      const extract = mockExtract(model());
      await runExtraction('spent 500 on swiggy', extract);
      expect(extract.mock.calls[0][4]).toEqual([]);
    });

    it('keeps the method the model picks, else uses the default, also when the model fails', async () => {
      const card = createPaymentMethod({ kind: PaymentKind.CreditCard, label: 'HDFC Regalia', issuer: 'HDFC Bank', network: CardNetwork.Visa, tint: 'blue' });
      const cash = listPaymentMethods().find((method) => method.kind === PaymentKind.Cash);
      setDefaultPaymentMethodId(cash?.id ?? null);

      const extract = mockExtract(model({ paymentMethod: 'HDFC Regalia' }));
      expect((await runExtraction('500 swiggy on hdfc card', extract)).draft.paymentMethodId).toBe(card.id);
      expect(extract.mock.calls[0][4]).toEqual([
        { id: card.id, name: 'HDFC Regalia', description: 'credit card, HDFC Bank, Visa' },
        { id: cash?.id, name: 'Cash', description: 'paid in cash' },
      ]);

      expect((await runExtraction('chai 20', mockExtract(model({ paymentMethod: 'None' })))).draft.paymentMethodId).toBe(cash?.id);

      const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      const failed = await runExtraction('chai 20', () => Promise.reject(new Error('busy')));
      expect(failed.draft.paymentMethodId).toBe(cash?.id);
      warn.mockRestore();
    });
  });
});

describe('split', () => {
  const split = (overrides: Partial<ModelExtraction>) => model({ splitWith: 'None', splitWays: 0, splitIncludesMe: true, ...overrides });

  describe('readSplit', () => {
    it('reads names said with split, in Title Case', () => {
      expect(readSplit('dinner 1200 split with rahul and amit', split({ splitWith: 'rahul, Amit', splitWays: 3 }))).toEqual({
        names: ['Rahul', 'Amit'],
        ways: 3,
        includeMe: true,
      });
    });

    it('separates names the model joins with "and" and drops me and repeats', () => {
      expect(readSplit('zomato 850 split between me and neha and neha', split({ splitWith: 'Me and Neha, neha' }))?.names).toEqual(['Neha']);
    });

    it('reads a head count with no names', () => {
      expect(readSplit('paid 900 for cab, split 3 ways', split({ splitWays: 3 }))).toEqual({ names: [], ways: 3, includeMe: true });
    });

    it('keeps the user out when the model says so', () => {
      expect(readSplit('lunch 1500 split between rahul and amit', split({ splitWith: 'Rahul, Amit', splitIncludesMe: false }))?.includeMe).toBe(false);
    });

    it.each([
      ['dinner with rahul 1200', 'Rahul'],
      ['gave 300 to ramesh', 'Ramesh'],
      ['lunch with amit and priya 900', 'Amit, Priya'],
    ])('makes no split when %p does not say split', (sentence, names) => {
      expect(readSplit(sentence, split({ splitWith: names, splitWays: 2 }))).toBeNull();
    });

    it('drops names that are not in the sentence', () => {
      expect(readSplit('pizza 600 split with ankit', split({ splitWith: 'Ankit, Rahul' }))?.names).toEqual(['Ankit']);
      expect(readSplit('pizza 600 split it', split({ splitWith: 'Rahul' }))).toBeNull();
    });

    it('drops a head count out of range', () => {
      expect(readSplit('split 1 way', split({ splitWays: 1 }))).toBeNull();
      expect(readSplit('split 50 ways', split({ splitWays: 50 }))).toBeNull();
      expect(readSplit('split 2.5 ways', split({ splitWays: 2.5 }))).toBeNull();
    });

    it('makes no split when the Split feature is off (no split fields)', () => {
      expect(readSplit('dinner 1200 split with rahul', model())).toBeNull();
    });
  });

  it('finds the head count in a sentence', () => {
    expect(withoutHeadCount('cab split 3 ways')).not.toMatch(/3/);
    expect(withoutHeadCount('drinks split five people')).not.toMatch(/five/);
    expect(withoutHeadCount('600 split between 2')).toMatch(/600/);
    expect(withoutHeadCount('600 split between 2')).not.toMatch(/2\b/);
  });

  describe('decideExtraction', () => {
    it('auto-saves a clear expense with its split', () => {
      const outcome = decideExtraction('dinner 1200 split with rahul and amit', split({ amountRupees: 1200, note: 'Dinner', splitWith: 'Rahul, Amit' }), hints);
      expect(outcome.decision).toBe(ExtractionDecision.AutoSave);
      expect(outcome.draft).toMatchObject({ amountPaise: 120000, split: { names: ['Rahul', 'Amit'], ways: null, includeMe: true } });
    });

    it('never takes the head count as the amount', () => {
      const outcome = decideExtraction('cab split 3 ways', split({ amountRupees: 3, category: 'Travel', note: 'Cab', splitWays: 3 }), hints);
      expect(outcome.decision).toBe(ExtractionDecision.Confirm);
      expect(outcome.draft.amountPaise).toBeNull();
      expect(outcome.draft.split).toEqual({ names: [], ways: 3, includeMe: true });
    });

    it('asks when the only number is the head count, even with another amount', () => {
      const outcome = decideExtraction('cab split three ways', split({ amountRupees: 200, category: 'Travel', splitWays: 3 }), hints);
      expect(outcome.decision).toBe(ExtractionDecision.Confirm);
      expect(outcome.draft.amountPaise).toBe(20000);
    });

    it('keeps an amount said next to the head count', () => {
      const outcome = decideExtraction('paid 900 for cab, split 3 ways', split({ amountRupees: 900, category: 'Travel', splitWays: 3 }), hints);
      expect(outcome.decision).toBe(ExtractionDecision.AutoSave);
      expect(outcome.draft.amountPaise).toBe(90000);
    });

    it('asks, not ignores, when the model calls a split not an expense', () => {
      const outcome = decideExtraction('cab split 3 ways', split({ isExpense: false, amountRupees: 0, splitWays: 3 }), hints);
      expect(outcome.decision).toBe(ExtractionDecision.Confirm);
      expect(decideExtraction('hey are you coming', split({ isExpense: false }), hints).decision).toBe(ExtractionDecision.Ignore);
    });

    it('adds no split to the draft when none was said', () => {
      expect(decideExtraction('spent 500 on swiggy', split({}), hints).draft).not.toHaveProperty('split');
    });
  });

  it('leaves the prompt unchanged when the Split feature is off', () => {
    expect(buildInstructions(hints, [], [], [], false)).toBe(buildInstructions(hints, []));
    expect(buildInstructions(hints, [])).not.toContain('split');
    expect(buildInstructions(hints, [], [], [], true)).toContain('splitWith');
  });

  describe('runExtraction', () => {
    beforeEach(() => {
      openMemoryDatabase();
    });

    it('asks for a split only when the Split feature is on', async () => {
      const off = jest.fn<ReturnType<ExtractFn>, Parameters<ExtractFn>>().mockResolvedValue(model());
      await runExtraction('dinner 500 split with rahul', off);
      expect(off.mock.calls[0][5]).toBe(false);

      setFeatureOn(Feature.Split, true);
      const on = jest.fn<ReturnType<ExtractFn>, Parameters<ExtractFn>>().mockResolvedValue(split({ splitWith: 'Rahul' }));
      const outcome = await runExtraction('dinner 500 split with rahul', on);
      expect(on.mock.calls[0][5]).toBe(true);
      expect(outcome.draft.split).toEqual({ names: ['Rahul'], ways: null, includeMe: true });
    });
  });
});
