import { CardNetwork, PaymentKind, type PaymentMethod } from '@/db/types';

import bankSms from '../../../tools/eval/bank-sms.json';
import {
  buildShareText,
  cardLength,
  detectNetwork,
  formatCardNumber,
  formatExpiryInput,
  isExpired,
  isValidExpiry,
  isValidIfsc,
  isValidUpiId,
  luhnValid,
  matchSmsPaymentMethod,
  pillLabel,
  smsCardDigits,
} from './payment-format';

function method(overrides: Partial<PaymentMethod>): PaymentMethod {
  return {
    id: 'm',
    kind: PaymentKind.CreditCard,
    label: 'HDFC Regalia',
    issuer: 'HDFC Bank',
    holderName: 'Suraj Verma',
    last4: '1111',
    network: CardNetwork.Visa,
    expiry: '08/29',
    ifsc: null,
    upiId: null,
    tint: 'blue',
    statementDay: 5,
    dueDay: 23,
    billPaidFor: null,
    note: 'Annual fee waived on 3L spend',
    sortOrder: 0,
    createdAt: 0,
    ...overrides,
  };
}

describe('card numbers', () => {
  it('detects the network from the first digits', () => {
    expect(detectNetwork('4111 1111')).toBe(CardNetwork.Visa);
    expect(detectNetwork('5500 0000')).toBe(CardNetwork.Mastercard);
    expect(detectNetwork('2221 0000')).toBe(CardNetwork.Mastercard);
    expect(detectNetwork('3782 822463')).toBe(CardNetwork.Amex);
    expect(detectNetwork('6070 1234')).toBe(CardNetwork.Rupay);
    expect(detectNetwork('6521 5000')).toBe(CardNetwork.Rupay);
    expect(detectNetwork('5081 2345')).toBe(CardNetwork.Rupay);
    expect(detectNetwork('6011 0000')).toBe(CardNetwork.Discover);
    expect(detectNetwork('3056 9309')).toBe(CardNetwork.Diners);
    expect(detectNetwork('9')).toBeNull();
  });

  it('knows the full length per network', () => {
    expect(cardLength(CardNetwork.Amex)).toBe(15);
    expect(cardLength(CardNetwork.Visa)).toBe(16);
    expect(cardLength(null)).toBe(19);
  });

  it('checks the Luhn digit', () => {
    expect(luhnValid('4111 1111 1111 1111')).toBe(true);
    expect(luhnValid('4111 1111 1111 1112')).toBe(false);
    expect(luhnValid('378282246310005')).toBe(true);
    expect(luhnValid('4111')).toBe(false);
  });

  it('groups digits as printed on the card', () => {
    expect(formatCardNumber('4111111111111111')).toBe('4111 1111 1111 1111');
    expect(formatCardNumber('378282246310005')).toBe('3782 822463 10005');
    expect(formatCardNumber('41111')).toBe('4111 1');
  });

  it('formats and checks the expiry', () => {
    expect(formatExpiryInput('0829')).toBe('08/29');
    expect(formatExpiryInput('08/2')).toBe('08/2');
    expect(isValidExpiry('08/29')).toBe(true);
    expect(isValidExpiry('13/29')).toBe(false);
    const nov2026 = new Date(2026, 10, 27).getTime();
    expect(isExpired('10/26', nov2026)).toBe(true);
    expect(isExpired('11/26', nov2026)).toBe(false);
  });

  it('checks IFSC and UPI IDs', () => {
    expect(isValidIfsc('HDFC0001234')).toBe(true);
    expect(isValidIfsc('HDFC1001234')).toBe(false);
    expect(isValidUpiId('suraj.v@okhdfcbank')).toBe(true);
    expect(isValidUpiId('9876543210@ybl')).toBe(true);
    expect(isValidUpiId('no-at-sign')).toBe(false);
  });
});

describe('labels', () => {
  it('makes a short pill label', () => {
    expect(pillLabel(method({}))).toBe('HDFC ·1111');
    expect(pillLabel(method({ issuer: '', last4: '1111' }))).toBe('HDFC Regalia ·1111');
    expect(pillLabel(method({ kind: PaymentKind.Upi, label: 'GPay', last4: null }))).toBe('GPay');
  });
});

describe('share text', () => {
  it('has every card field, the CVV included, and no name from Kharcha', () => {
    expect(buildShareText(method({}), { number: '4111111111111111', cvv: '123' })).toBe(
      ['*HDFC Bank Visa credit card*', '', 'Name on card: Suraj Verma', 'Card number: 4111 1111 1111 1111', 'Expiry: 08/29', 'CVV: 123'].join('\n'),
    );
  });

  it('never has the PIN, the bill dates or the note', () => {
    const text = buildShareText(method({}), { number: '4111111111111111', cvv: '123', pin: '9876' });
    expect(text).not.toContain('9876');
    expect(text).not.toMatch(/PIN|due|statement|bill/i);
    expect(text).not.toContain('Annual fee');
    expect(text).not.toContain('Regalia');
  });

  it('leaves out empty fields', () => {
    const upi = method({ kind: PaymentKind.Upi, label: 'GPay', upiId: 'suraj@okaxis', holderName: '', network: null, expiry: null });
    expect(buildShareText(upi, null)).toBe('*UPI*\n\nUPI ID: suraj@okaxis');
    const bank = method({ kind: PaymentKind.BankAccount, label: 'SBI Savings', issuer: 'SBI', ifsc: 'SBIN0001234', network: null, expiry: null });
    expect(buildShareText(bank, { number: '12345678901' })).toBe(
      '*SBI account*\n\nAccount holder: Suraj Verma\nAccount number: 12345678901\nIFSC: SBIN0001234\nBank: SBI',
    );
    const card = method({ issuer: '', network: CardNetwork.Other, kind: PaymentKind.DebitCard });
    expect(buildShareText(card, null).split('\n')[0]).toBe('*Debit card*');
  });
});

describe('bank SMS digits', () => {
  it('finds the card or account digits', () => {
    expect(smsCardDigits('Spent INR 3,499 Axis Bank Card no. XX7788 19-11-26')).toEqual(['7788']);
    expect(smsCardDigits('Rs 642.00 debited from a/c **3344 on 19-11-26')).toEqual(['3344']);
    expect(smsCardDigits('Rs.799.00 spent on your SBI Credit Card ending 4455 at BOOKMYSHOW')).toEqual(['4455']);
    expect(smsCardDigits('Spent Rs.2,340 On HDFC Bank Card 1234 At DMART')).toEqual(['1234']);
    expect(smsCardDigits('spent on your Amex card ending 31004 at ZEPTO')).toEqual(['1004']);
    expect(smsCardDigits('INR307.90 spent at ZEPTO MARKETPLACE P on RBL Bank credit card (7737) on 24-11-2026')).toEqual(['7737']);
    expect(smsCardDigits('ICICI Bank Acct XX123 debited for Rs 85.00')).toEqual([]);
  });

  it('finds digits in every debit SMS of the eval set that shows them', () => {
    const samples = bankSms as { sentence: string; isExpense?: boolean }[];
    const debits = samples.filter((sample) => sample.isExpense !== false && /(?:x|\*|ending|card)\s?\d{4,}/i.test(sample.sentence));
    expect(debits.length).toBeGreaterThan(10);
    debits.forEach((sample) => expect(smsCardDigits(sample.sentence)).not.toEqual([]));
  });

  it('matches only one saved card or account', () => {
    const methods = [
      { id: 'card', kind: PaymentKind.CreditCard, last4: '7788' },
      { id: 'bank', kind: PaymentKind.BankAccount, last4: '1234' },
      { id: 'upi', kind: PaymentKind.Upi, last4: '3344' },
    ];
    expect(matchSmsPaymentMethod('Axis Bank Card no. XX7788', methods)).toBe('card');
    expect(matchSmsPaymentMethod('debited from A/c XX1234', methods)).toBe('bank');
    expect(matchSmsPaymentMethod('debited from a/c **3344', methods)).toBeNull();
    expect(matchSmsPaymentMethod('from A/c XX1234 towards Card XX7788 bill', methods)).toBeNull();
    expect(matchSmsPaymentMethod('debited from A/c XX9999', methods)).toBeNull();
  });
});
