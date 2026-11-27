/**
 * @jest-environment node
 */
import { MockLanguageModelV4 } from 'ai/test';

import { createExtractor } from './model-extractor';

const hints = [
  { id: 'food', name: 'Food', description: 'restaurants', keywords: 'swiggy' },
  { id: 'travel', name: 'Travel', description: 'cabs', keywords: 'uber' },
];

const ANSWER = { note: 'Swiggy', amountRupees: 500, amountUnsure: false, category: 'Food', categoryUnsure: false, isExpense: true };

type GenerateResult = Awaited<ReturnType<MockLanguageModelV4['doGenerate']>>;

function mockModel(text: string) {
  return new MockLanguageModelV4({
    doGenerate: async (): Promise<GenerateResult> => ({
      content: [{ type: 'text', text }],
      finishReason: { unified: 'stop', raw: undefined },
      usage: {
        inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 10, text: 10, reasoning: undefined },
      },
      warnings: [],
    }),
  });
}

describe('createExtractor (real AI SDK path, mock model)', () => {
  it('sends instructions, prompt and a JSON schema in the field order the app relies on', async () => {
    const model = mockModel(JSON.stringify(ANSWER));
    const extract = createExtractor(() => model);

    const output = await extract('spent 500 on swiggy', hints, [{ note: 'Uber', categoryName: 'Travel' }]);

    expect(output).toEqual(ANSWER);
    const call = model.doGenerateCalls[0];
    const system = call.prompt.find((message) => message.role === 'system');
    expect(system?.content).toContain('- Food: restaurants');
    expect(system?.content).toContain('- Uber → Travel');
    expect(JSON.stringify(call.prompt)).toContain('spent 500 on swiggy');

    expect(call.responseFormat?.type).toBe('json');
    const schema = call.responseFormat?.type === 'json' ? call.responseFormat.schema : undefined;
    const properties = (schema as { properties?: Record<string, { enum?: string[] }> } | undefined)?.properties ?? {};
    expect(Object.keys(properties)).toEqual(['note', 'amountRupees', 'amountUnsure', 'category', 'categoryUnsure', 'isExpense']);
    expect(properties.category.enum).toEqual(['Food', 'Travel']);
    expect(call.temperature).toBe(0);
  });

  it('sends the user rules in the instructions, without changing the schema', async () => {
    const model = mockModel(JSON.stringify(ANSWER));
    const extract = createExtractor(() => model);

    await extract('salon 300', hints, [], [], [], false, [{ term: 'salon', categoryId: 'travel' }]);

    const call = model.doGenerateCalls[0];
    const system = call.prompt.find((message) => message.role === 'system');
    expect(system?.content).toContain('- salon → Travel');
    const schema = call.responseFormat?.type === 'json' ? call.responseFormat.schema : undefined;
    const properties = (schema as { properties?: Record<string, unknown> } | undefined)?.properties ?? {};
    expect(Object.keys(properties)).toEqual(['note', 'amountRupees', 'amountUnsure', 'category', 'categoryUnsure', 'isExpense']);
  });

  it('adds the activity field last, with "None", only when there are activities', async () => {
    const model = mockModel(JSON.stringify({ ...ANSWER, activity: 'Goa Trip' }));
    const extract = createExtractor(() => model);

    const output = await extract('goa lunch 800', hints, [], [{ id: 'goa', name: 'Goa Trip', description: 'beach holiday' }]);

    expect(output.activity).toBe('Goa Trip');
    const call = model.doGenerateCalls[0];
    const system = call.prompt.find((message) => message.role === 'system');
    expect(system?.content).toContain('- Goa Trip: beach holiday');
    const schema = call.responseFormat?.type === 'json' ? call.responseFormat.schema : undefined;
    const properties = (schema as { properties?: Record<string, { enum?: string[] }> } | undefined)?.properties ?? {};
    expect(Object.keys(properties)).toEqual(['note', 'amountRupees', 'amountUnsure', 'category', 'categoryUnsure', 'isExpense', 'activity']);
    expect(properties.activity.enum).toEqual(['Goa Trip', 'None']);
  });

  it('adds the payment field after the activity, with "None", only when there are methods', async () => {
    const model = mockModel(JSON.stringify({ ...ANSWER, activity: 'None', paymentMethod: 'HDFC Regalia' }));
    const extract = createExtractor(() => model);
    const goa = [{ id: 'goa', name: 'Goa Trip', description: 'beach holiday' }];
    const cards = [{ id: 'hdfc', name: 'HDFC Regalia', description: 'credit card, HDFC Bank' }];

    const output = await extract('500 swiggy hdfc card', hints, [], goa, cards);

    expect(output.paymentMethod).toBe('HDFC Regalia');
    const call = model.doGenerateCalls[0];
    const schema = call.responseFormat?.type === 'json' ? call.responseFormat.schema : undefined;
    const properties = (schema as { properties?: Record<string, { enum?: string[] }> } | undefined)?.properties ?? {};
    expect(Object.keys(properties)).toEqual(['note', 'amountRupees', 'amountUnsure', 'category', 'categoryUnsure', 'isExpense', 'activity', 'paymentMethod']);
    expect(properties.paymentMethod.enum).toEqual(['HDFC Regalia', 'None']);
  });

  it('adds the split fields last, only when the Split feature is on', async () => {
    const model = mockModel(JSON.stringify({ ...ANSWER, splitWith: 'Rahul', splitWays: 0, splitIncludesMe: true }));
    const extract = createExtractor(() => model);

    const output = await extract('swiggy 500 split with rahul', hints, [], [], [], true);

    expect(output.splitWith).toBe('Rahul');
    const call = model.doGenerateCalls[0];
    const system = call.prompt.find((message) => message.role === 'system');
    expect(system?.content).toContain('splitWith is the first names');
    const schema = call.responseFormat?.type === 'json' ? call.responseFormat.schema : undefined;
    const properties = (schema as { properties?: Record<string, unknown> } | undefined)?.properties ?? {};
    expect(Object.keys(properties)).toEqual([
      'note',
      'amountRupees',
      'amountUnsure',
      'category',
      'categoryUnsure',
      'isExpense',
      'splitWith',
      'splitWays',
      'splitIncludesMe',
    ]);
  });

  it('rejects an answer whose category is not in the list', async () => {
    const extract = createExtractor(() => mockModel(JSON.stringify({ ...ANSWER, category: 'Pets' })));
    await expect(extract('vet 900', hints, [])).rejects.toThrow();
  });

  it('rejects text that is not JSON', async () => {
    const extract = createExtractor(() => mockModel('I think it is food'));
    await expect(extract('spent 500', hints, [])).rejects.toThrow();
  });

  it('refuses to run with no categories', async () => {
    const extract = createExtractor(() => mockModel('{}'));
    await expect(extract('spent 500', [], [])).rejects.toThrow('No categories');
  });
});
