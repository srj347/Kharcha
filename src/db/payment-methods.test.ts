/**
 * @jest-environment node
 */
import { deletePaymentMethod, savePaymentMethod } from '@/features/payments/payment-methods.service';
import { setSecretStore, type SecretStore } from '@/features/payments/payment-secrets';
import type { PaymentSecret } from '@/features/payments/payment-format';

import { listCategories } from './categories.repo';
import { migrate } from './migrations';
import {
  addPaymentAttachment,
  addPaymentPerk,
  createPaymentMethod,
  deletePaymentPerk,
  listPaymentPerks,
  PaymentPerkError,
  setBillPaid,
  setPaymentNote,
  updatePaymentPerk,
  getDefaultPaymentMethodId,
  getPaymentMethod,
  listPaymentAttachments,
  listPaymentMethods,
  monthPaymentTotals,
  PaymentLabelError,
  removePaymentMethod,
  setDefaultPaymentMethodId,
  updatePaymentMethod,
} from './payment-methods.repo';
import { addSmsReview, getSmsReview } from './sms-reviews.repo';
import { openMemoryDatabase } from './testing/memory-db';
import { addTransaction, getTransaction, listTransactions, updateTransaction } from './transactions.repo';
import { CardNetwork, PaymentKind, PerkKind, TransactionSource } from './types';

const secrets = new Map<string, PaymentSecret>();
const memoryStore: SecretStore = {
  get: async (id) => secrets.get(id) ?? null,
  set: async (id, secret) => {
    secrets.set(id, secret);
  },
  remove: async (id) => {
    secrets.delete(id);
  },
};

function foodId(): string {
  const found = listCategories().find((category) => category.name === 'Food');
  if (!found) throw new Error('No Food category');
  return found.id;
}

function newCard(label = 'HDFC Regalia') {
  return createPaymentMethod({ kind: PaymentKind.CreditCard, label, issuer: 'HDFC', last4: '4321', network: CardNetwork.Visa, expiry: '08/29', tint: 'blue' });
}

function add(amountPaise: number, paymentMethodId: string | null, occurredAt = new Date(2026, 10, 18, 12).getTime()) {
  return addTransaction({ amountPaise, categoryId: foodId(), paymentMethodId, note: 'x', source: TransactionSource.Manual, occurredAt });
}

beforeEach(() => {
  openMemoryDatabase();
  secrets.clear();
  setSecretStore(memoryStore);
});

describe('migration to payment methods', () => {
  it('keeps old expenses and SMS reviews, with no method, and adds Cash', () => {
    const adapter = openMemoryDatabase(3);
    adapter.run(
      `INSERT INTO transactions (id, amount_paise, category_id, note, source, raw_text, occurred_at, created_at, updated_at)
       VALUES ('old', 50000, ?, 'Swiggy', 'voice', NULL, 1, 1, 1)`,
      [foodId()],
    );
    adapter.run("INSERT INTO sms_reviews (id, raw_text, note, received_at, created_at) VALUES ('r', 'sms', '', 1, 1)");
    migrate(adapter);
    expect(getTransaction('old')).toMatchObject({ paymentMethodId: null, paymentMethodLabel: null });
    expect(getSmsReview('r')?.paymentMethodId).toBeNull();
    expect(listPaymentMethods().map((method) => [method.kind, method.label])).toEqual([[PaymentKind.Cash, 'Cash']]);
  });
});

describe('payment methods', () => {
  it('lists cards first and keeps labels unique among active methods', () => {
    newCard();
    createPaymentMethod({ kind: PaymentKind.Upi, label: 'GPay', upiId: 'me@okhdfc', tint: 'teal' });
    expect(listPaymentMethods().map((method) => method.label)).toEqual(['HDFC Regalia', 'GPay', 'Cash']);
    expect(() => newCard('hdfc regalia')).toThrow(PaymentLabelError);
    expect(() => newCard('none')).toThrow(PaymentLabelError);
    expect(() => newCard('  ')).toThrow(PaymentLabelError);
  });

  it('stores IFSC in capitals and empty fields as null', () => {
    const bank = createPaymentMethod({ kind: PaymentKind.BankAccount, label: 'SBI', ifsc: 'sbin0001234', upiId: '  ', tint: 'slate' });
    expect(getPaymentMethod(bank.id)).toMatchObject({ ifsc: 'SBIN0001234', upiId: null, network: null });
  });

  it('joins the label to expenses and checks the id', () => {
    const card = newCard();
    const saved = add(100, card.id);
    expect(saved).toMatchObject({ paymentMethodId: card.id, paymentMethodLabel: 'HDFC Regalia' });
    expect(() => add(100, 'missing')).toThrow('Unknown payment method');
    updateTransaction(saved.id, { amountPaise: 100, categoryId: foodId(), activityId: null, paymentMethodId: null, note: '', occurredAt: saved.occurredAt });
    expect(getTransaction(saved.id)?.paymentMethodId).toBeNull();
  });

  it('archives a used method so totals keep its name, and deletes an unused one', () => {
    const used = newCard();
    const unused = newCard('Spare');
    add(500, used.id);
    setDefaultPaymentMethodId(used.id);
    removePaymentMethod(used.id);
    removePaymentMethod(unused.id);
    expect(getPaymentMethod(unused.id)).toBeNull();
    expect(getPaymentMethod(used.id)?.label).toBe('HDFC Regalia');
    expect(listPaymentMethods().map((method) => method.label)).toEqual(['Cash']);
    expect(listTransactions({ limit: 10 })[0]?.paymentMethodLabel).toBe('HDFC Regalia');
    expect(getDefaultPaymentMethodId()).toBeNull();
    // The name is free again for a new card.
    expect(() => newCard()).not.toThrow();
  });

  it('removes attachments and clears SMS review drafts with the method', () => {
    const card = newCard();
    addPaymentAttachment({ id: 'a1', methodId: card.id, name: 'front.jpg', mimeType: 'image/jpeg', path: `payment-attachments/${card.id}/a1.jpg` });
    const review = addSmsReview({ rawText: 'sms', amountPaise: 100, categoryId: null, paymentMethodId: card.id, note: '', receivedAt: 1 });
    removePaymentMethod(card.id);
    expect(listPaymentAttachments(card.id)).toEqual([]);
    expect(getSmsReview(review.id)?.paymentMethodId).toBeNull();
  });

  it('ignores a default that was archived', () => {
    const card = newCard();
    setDefaultPaymentMethodId(card.id);
    expect(getDefaultPaymentMethodId()).toBe(card.id);
    add(100, card.id);
    removePaymentMethod(card.id);
    setDefaultPaymentMethodId(card.id);
    expect(getDefaultPaymentMethodId()).toBeNull();
  });

  it('totals a month per method, with one "Not set" row', () => {
    const card = newCard();
    add(300, card.id);
    add(200, card.id);
    add(1000, null);
    add(999, card.id, new Date(2026, 9, 31, 12).getTime());
    expect(monthPaymentTotals('2026-11')).toEqual([
      { paymentMethodId: null, label: 'Not set', kind: null, tint: 'slate', totalPaise: 1000 },
      { paymentMethodId: card.id, label: 'HDFC Regalia', kind: PaymentKind.CreditCard, tint: 'blue', totalPaise: 500 },
    ]);
  });
});

describe('payment methods service', () => {
  it('saves the secret in the store and the last 4 digits in the row', async () => {
    const card = await savePaymentMethod(null, { kind: PaymentKind.CreditCard, label: 'Axis', tint: 'purple' }, { number: '4111111111111111', cvv: '123' });
    expect(card.last4).toBe('1111');
    expect(secrets.get(card.id)).toEqual({ number: '4111111111111111', cvv: '123' });

    await savePaymentMethod(card.id, { kind: PaymentKind.CreditCard, label: 'Axis Ace', tint: 'purple', last4: card.last4 });
    expect(getPaymentMethod(card.id)).toMatchObject({ label: 'Axis Ace', last4: '1111' });
    expect(secrets.get(card.id)?.cvv).toBe('123');

    await deletePaymentMethod(card.id);
    expect(secrets.has(card.id)).toBe(false);
    expect(getPaymentMethod(card.id)).toBeNull();
  });

  it('removes a new method again when the Keychain write fails', async () => {
    setSecretStore({ ...memoryStore, set: () => Promise.reject(new Error('keychain')) });
    await expect(savePaymentMethod(null, { kind: PaymentKind.DebitCard, label: 'SBI Debit', tint: 'blue' }, { number: '5500000000000004' })).rejects.toThrow(
      'keychain',
    );
    expect(listPaymentMethods().map((method) => method.label)).toEqual(['Cash']);
  });

  it('keeps the update when the label is taken', () => {
    const card = newCard();
    newCard('Other');
    expect(() => updatePaymentMethod(card.id, { kind: PaymentKind.CreditCard, label: 'other', tint: 'blue' })).toThrow(PaymentLabelError);
  });
});

describe('billing days, note and perks', () => {
  it('keeps billing days for credit cards only', () => {
    const card = createPaymentMethod({ kind: PaymentKind.CreditCard, label: 'Regalia', statementDay: 5, dueDay: 23, tint: 'blue' });
    expect(getPaymentMethod(card.id)).toMatchObject({ statementDay: 5, dueDay: 23, note: '' });
    const debit = createPaymentMethod({ kind: PaymentKind.DebitCard, label: 'Debit', statementDay: 5, dueDay: 23, tint: 'blue' });
    expect(getPaymentMethod(debit.id)).toMatchObject({ statementDay: null, dueDay: null });
    updatePaymentMethod(card.id, { kind: PaymentKind.CreditCard, label: 'Regalia', statementDay: 40, dueDay: 12, tint: 'blue' });
    expect(getPaymentMethod(card.id)).toMatchObject({ statementDay: null, dueDay: 12 });
  });

  it('marks a bill as paid and undoes it, also across edits', () => {
    const card = createPaymentMethod({ kind: PaymentKind.CreditCard, label: 'Regalia', statementDay: 25, dueDay: 2, tint: 'blue' });
    expect(getPaymentMethod(card.id)?.billPaidFor).toBeNull();
    setBillPaid(card.id, '2026-12-02');
    updatePaymentMethod(card.id, { kind: PaymentKind.CreditCard, label: 'Regalia', statementDay: 25, dueDay: 2, tint: 'rose' });
    expect(getPaymentMethod(card.id)?.billPaidFor).toBe('2026-12-02');
    setBillPaid(card.id, null);
    expect(getPaymentMethod(card.id)?.billPaidFor).toBeNull();
  });

  it('keeps the note when the method is edited', () => {
    const card = newCard();
    setPaymentNote(card.id, '  Fee waived on 3L spend ');
    updatePaymentMethod(card.id, { kind: PaymentKind.CreditCard, label: 'HDFC Regalia Gold', tint: 'blue' });
    expect(getPaymentMethod(card.id)?.note).toBe('Fee waived on 3L spend');
  });

  it('lists benefits first, then offers by end date, no end date last', () => {
    const card = newCard();
    addPaymentPerk(card.id, { kind: PerkKind.Offer, headline: 'No end', detail: '', endsOn: null });
    addPaymentPerk(card.id, { kind: PerkKind.Offer, headline: 'Late', detail: '', endsOn: '2026-12-31' });
    addPaymentPerk(card.id, { kind: PerkKind.Benefit, headline: '5x', detail: 'SmartBuy', endsOn: '2026-01-01' });
    const soon = addPaymentPerk(card.id, { kind: PerkKind.Offer, headline: 'Soon', detail: 'Myntra', endsOn: '2026-11-30' });
    const perks = listPaymentPerks(card.id);
    expect(perks.map((perk) => perk.headline)).toEqual(['5x', 'Soon', 'Late', 'No end']);
    expect(perks[0]?.endsOn).toBeNull(); // a benefit has no end date

    updatePaymentPerk(soon, { kind: PerkKind.Offer, headline: ' 10%  off ', detail: 'Myntra', endsOn: '2027-01-15' });
    expect(listPaymentPerks(card.id).map((perk) => perk.headline)).toEqual(['5x', 'Late', '10% off', 'No end']);
    deletePaymentPerk(soon);
    expect(listPaymentPerks(card.id)).toHaveLength(3);
    expect(() => addPaymentPerk(card.id, { kind: PerkKind.Benefit, headline: '  ', detail: '', endsOn: null })).toThrow(PaymentPerkError);
  });

  it('removes perks with the method, also when it is archived', () => {
    const card = newCard();
    addPaymentPerk(card.id, { kind: PerkKind.Benefit, headline: '5x', detail: '', endsOn: null });
    add(1000, card.id);
    removePaymentMethod(card.id);
    expect(listPaymentPerks(card.id)).toEqual([]);
  });

  it('saves a PIN with the number and keeps it on edit', async () => {
    const saved = await savePaymentMethod(null, { kind: PaymentKind.CreditCard, label: 'Regalia', tint: 'blue' }, { number: '4111111111111111', pin: '9876' });
    expect(secrets.get(saved.id)).toEqual({ number: '4111111111111111', pin: '9876' });
    await savePaymentMethod(saved.id, { kind: PaymentKind.CreditCard, label: 'Regalia', expiry: '09/30', tint: 'blue' });
    expect(secrets.get(saved.id)?.pin).toBe('9876');
  });
});
