/**
 * @jest-environment node
 */
import { createActivity, setOngoingActivity } from '@/db/activities.repo';
import { listCategories } from '@/db/categories.repo';
import { saveCategoryRule } from '@/db/category-rules.repo';
import { createPaymentMethod, setDefaultPaymentMethodId } from '@/db/payment-methods.repo';
import { listSmsReviews } from '@/db/sms-reviews.repo';
import { openMemoryDatabase } from '@/db/testing/memory-db';
import { addTransaction, listTransactions } from '@/db/transactions.repo';
import { CategoryRuleSource, PaymentKind, TransactionSource } from '@/db/types';
import type { ExtractFn, ModelExtraction } from '@/features/extract/extraction.types';
import { smsPaymentMethodId } from '@/features/payments/payment-hints';
import { Feature, setFeatureOn } from '@/features/flags/feature-flags';

import { pendingMessages, type QueuedMessage } from './bank-message-queue';
import { processBankMessages, summaryMessage } from './process-bank-messages';
import { buildSmsInstructions, buildSmsPrompt } from './sms-prompt';

// Jest has no native SettingsManager (UserDefaults).
jest.mock('react-native/Libraries/Settings/Settings', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), watchKeys: jest.fn(), clearWatch: jest.fn() },
}));

const SWIGGY = 'Rs.450.00 debited from A/c XX1234 to VPA swiggy@ybl (UPI Ref 532114567890)';
const PERSON = 'Sent Rs.200.00 From HDFC Bank A/C x5678 To RAMESH KUMAR On 19/11/26';
const OTP = '547812 is the OTP for your transaction of INR 2,499.00 at FLIPKART';
const RECEIVED_AT = Date.UTC(2026, 10, 19, 4, 30);

const ANSWERS: Record<string, ModelExtraction> = {
  [SWIGGY]: { note: 'Swiggy', amountRupees: 450, amountUnsure: false, category: 'Food', categoryUnsure: false, isExpense: true },
  [PERSON]: { note: 'Ramesh Kumar', amountRupees: 200, amountUnsure: false, category: 'Other', categoryUnsure: true, isExpense: true },
  [OTP]: { note: 'Flipkart', amountRupees: 2499, amountUnsure: false, category: 'Shopping', categoryUnsure: false, isExpense: false },
};

const fakeModel: ExtractFn = async (text) => {
  const answer = ANSWERS[text];
  if (!answer) throw new Error('model not available');
  return answer;
};

function queued(seq: number, text: string): QueuedMessage {
  return { seq, text, receivedAt: RECEIVED_AT + seq };
}

function categoryId(name: string): string {
  const found = listCategories().find((category) => category.name === name);
  if (!found) throw new Error(`No category ${name}`);
  return found.id;
}

describe('pendingMessages', () => {
  it('keeps well-formed messages after the processed seq, oldest first', () => {
    const queue = [
      { seq: 3, text: 'c', receivedAt: 3 },
      { seq: 1, text: 'a', receivedAt: 1 },
      { seq: 2, text: 'b', receivedAt: 2 },
      { seq: 4, text: '   ', receivedAt: 4 },
      { seq: '5', text: 'e', receivedAt: 5 },
      null,
    ];
    expect(pendingMessages(queue, 1).map((message) => message.seq)).toEqual([2, 3]);
    expect(pendingMessages(queue, undefined).map((message) => message.seq)).toEqual([1, 2, 3]);
    expect(pendingMessages(undefined, 0)).toEqual([]);
  });
});

describe('processBankMessages', () => {
  beforeEach(() => {
    openMemoryDatabase();
  });

  it('saves clear expenses, keeps unclear ones to check, drops the rest', async () => {
    const done: number[] = [];
    const summary = await processBankMessages(
      [queued(1, SWIGGY), queued(2, PERSON), queued(3, OTP), queued(4, 'model fails on this')],
      fakeModel,
      (seq) => done.push(seq),
    );

    expect(done).toEqual([1, 2, 3, 4]);
    expect(summary.saved).toHaveLength(1);
    expect(summary.toCheck).toBe(2);
    expect(summary.skipped).toBe(1);

    const [saved] = listTransactions({ limit: 10 });
    expect(saved).toMatchObject({
      amountPaise: 45000,
      categoryName: 'Food',
      note: 'Swiggy',
      source: TransactionSource.Sms,
      rawText: SWIGGY,
      occurredAt: RECEIVED_AT + 1,
    });

    const reviews = listSmsReviews();
    expect(reviews.map((review) => review.rawText)).toEqual([PERSON, 'model fails on this']);
    expect(reviews[0]).toMatchObject({ amountPaise: 20000, categoryId: categoryId('Other'), note: 'Ramesh Kumar', receivedAt: RECEIVED_AT + 2 });
    expect(reviews[1]).toMatchObject({ amountPaise: null, categoryId: null, note: '' });
  });

  it('uses the rules the user taught', async () => {
    saveCategoryRule({ term: 'swiggy', categoryId: categoryId('Fun'), source: CategoryRuleSource.Text });
    const summary = await processBankMessages([queued(1, SWIGGY)], fakeModel, () => undefined);
    expect(summary.saved.map((row) => row.categoryName)).toEqual(['Fun']);
  });

  it('does not save the same SMS twice', async () => {
    await processBankMessages([queued(1, SWIGGY)], fakeModel, () => undefined);
    const again = await processBankMessages([queued(2, SWIGGY), queued(3, PERSON), queued(4, PERSON)], fakeModel, () => undefined);
    expect(again).toMatchObject({ saved: [], toCheck: 1, skipped: 2 });
    expect(listTransactions({ limit: 10 })).toHaveLength(1);
  });

  it('treats an SMS as new when only a voice entry has the same text', async () => {
    addTransaction({ amountPaise: 45000, categoryId: categoryId('Food'), note: 'Swiggy', source: TransactionSource.Voice, rawText: SWIGGY });
    const summary = await processBankMessages([queued(1, SWIGGY)], fakeModel, () => undefined);
    expect(summary.saved).toHaveLength(1);
  });

  it('adds the ongoing activity only to SMS that arrived after it started', async () => {
    setFeatureOn(Feature.Activities, true);
    const trip = createActivity({ name: 'Goa Trip', icon: 'airplane', tint: 'blue' });
    setOngoingActivity(trip.id, RECEIVED_AT + 2);
    const before = { seq: 1, text: SWIGGY, receivedAt: RECEIVED_AT + 1 };
    const after = { seq: 2, text: `${SWIGGY} again`, receivedAt: RECEIVED_AT + 3 };
    const answers: ExtractFn = async (text) => ({ ...ANSWERS[SWIGGY], note: text });
    const summary = await processBankMessages([before, after], answers, () => undefined);
    expect(summary.saved.map((row) => row.activityName)).toEqual([null, 'Goa Trip']);
  });
});

describe('summaryMessage', () => {
  beforeEach(() => {
    openMemoryDatabase();
  });

  it('describes one saved expense, many, and SMS to check', () => {
    const one = addTransaction({ amountPaise: 45000, categoryId: categoryId('Food'), note: 'Swiggy', source: TransactionSource.Sms });
    expect(summaryMessage({ saved: [one], toCheck: 0, skipped: 0 })).toBe('Saved ₹450 · Food · Swiggy from SMS');
    expect(summaryMessage({ saved: [one, one], toCheck: 1, skipped: 3 })).toBe('Saved 2 expenses from bank SMS · 1 bank SMS to check');
    expect(summaryMessage({ saved: [], toCheck: 2, skipped: 0 })).toBe('2 bank SMS to check');
    expect(summaryMessage({ saved: [], toCheck: 0, skipped: 4 })).toBeNull();
  });
});

describe('SMS prompt', () => {
  const hints = [
    { id: '1', name: 'Food', description: 'restaurants', keywords: 'swiggy' },
    { id: '2', name: 'Other', description: 'anything else', keywords: '' },
  ];

  it('lists the categories and only the examples whose categories exist', () => {
    const text = buildSmsInstructions(hints, [{ note: 'Uber', categoryName: 'Travel' }]);
    expect(text).toContain('- Food: restaurants (for example swiggy)');
    expect(text).toContain('swiggy@ybl');
    expect(text).not.toContain('MYNTRA');
    expect(text).not.toContain('Uber → Travel');
  });

  it('puts the SMS on one line and swaps double quotes', () => {
    expect(buildSmsPrompt('  Rs 50\n paid to "Chai Point"  ')).toBe(`SMS: "Rs 50 paid to 'Chai Point'"\nRecord:`);
  });
});

describe('bank SMS payment method', () => {
  beforeEach(() => {
    openMemoryDatabase();
  });

  it('picks the saved method from the digits in the SMS, else the default', async () => {
    const account = createPaymentMethod({ kind: PaymentKind.BankAccount, label: 'SBI Savings', last4: '1234', tint: 'teal' });
    const card = createPaymentMethod({ kind: PaymentKind.CreditCard, label: 'Axis Ace', last4: '9999', tint: 'rose' });
    setDefaultPaymentMethodId(card.id);

    const summary = await processBankMessages([queued(1, SWIGGY), queued(2, PERSON)], fakeModel, () => undefined);

    expect(summary.saved[0]).toMatchObject({ note: 'Swiggy', paymentMethodId: account.id, paymentMethodLabel: 'SBI Savings' });
    // x5678 is a card or account the user has not saved: not set, not the default.
    expect(listSmsReviews()[0]).toMatchObject({ note: 'Ramesh Kumar', paymentMethodId: null });
    // An SMS with no digits gets the default.
    expect(smsPaymentMethodId('Paid Rs.60 to Ramu Tea Stall. UPI Ref 532311223344')).toBe(card.id);
  });
});
