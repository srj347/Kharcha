// Pure helpers for payment methods: card network detection, checks, masking,
// the share message and the card digits in a bank SMS. No native imports, so
// unit tests run them directly.
import { CardNetwork, PaymentKind, type PaymentMethod } from '@/db/types';

export interface PaymentSecret {
  number?: string; // full card or account number, digits only
  cvv?: string;
  pin?: string; // cards only; never shown on the card face, copied or shared
}

export function digitsOnly(text: string): string {
  return text.replace(/\D/g, '');
}

export const KIND_LABELS: Record<PaymentKind, string> = {
  [PaymentKind.CreditCard]: 'Credit card',
  [PaymentKind.DebitCard]: 'Debit card',
  [PaymentKind.BankAccount]: 'Bank account',
  [PaymentKind.Upi]: 'UPI',
  [PaymentKind.Cash]: 'Cash',
};

export const KIND_SYMBOLS: Record<PaymentKind, string> = {
  [PaymentKind.CreditCard]: 'creditcard',
  [PaymentKind.DebitCard]: 'creditcard',
  [PaymentKind.BankAccount]: 'building.columns',
  [PaymentKind.Upi]: 'qrcode',
  [PaymentKind.Cash]: 'banknote',
};

export const NETWORK_LABELS: Record<CardNetwork, string> = {
  [CardNetwork.Visa]: 'Visa',
  [CardNetwork.Mastercard]: 'Mastercard',
  [CardNetwork.Rupay]: 'RuPay',
  [CardNetwork.Amex]: 'Amex',
  [CardNetwork.Diners]: 'Diners Club',
  [CardNetwork.Discover]: 'Discover',
  [CardNetwork.Other]: 'Other',
};

export function isCard(kind: PaymentKind): boolean {
  return kind === PaymentKind.CreditCard || kind === PaymentKind.DebitCard;
}

// Card network from the first digits (IIN ranges). Discover 6011 comes
// before RuPay 60, and RuPay 6521–6531 before Discover 65.
export function detectNetwork(cardNumber: string): CardNetwork | null {
  const digits = digitsOnly(cardNumber);
  if (digits.length < 2) return null;
  const two = Number(digits.slice(0, 2));
  const four = Number(digits.slice(0, 4));
  const six = Number(digits.slice(0, 6));
  if (digits.startsWith('4')) return CardNetwork.Visa;
  if (two === 34 || two === 37) return CardNetwork.Amex;
  if ((two >= 51 && two <= 55) || (digits.length >= 4 && four >= 2221 && four <= 2720)) return CardNetwork.Mastercard;
  const three = Number(digits.slice(0, 3));
  if (four === 6011 || (digits.length >= 3 && three >= 644 && three <= 649)) return CardNetwork.Discover;
  if (two === 60 || two === 81 || two === 82 || three === 508) return CardNetwork.Rupay;
  if (digits.length >= 6 && six >= 652150 && six <= 653149) return CardNetwork.Rupay;
  if (two === 65) return CardNetwork.Discover;
  if (two === 36 || two === 38 || two === 30) return CardNetwork.Diners;
  return null;
}

// The full length of a card number on this network (Diners and unknown
// networks can be up to 19 digits).
export function cardLength(network: CardNetwork | null): number {
  switch (network) {
    case CardNetwork.Amex:
      return 15;
    case CardNetwork.Visa:
    case CardNetwork.Mastercard:
    case CardNetwork.Rupay:
    case CardNetwork.Discover:
      return 16;
    default:
      return 19;
  }
}

export function luhnValid(cardNumber: string): boolean {
  const digits = digitsOnly(cardNumber);
  if (digits.length < 12 || digits.length > 19) return false;
  let sum = 0;
  for (let index = 0; index < digits.length; index += 1) {
    let value = Number(digits[digits.length - 1 - index]);
    if (index % 2 === 1) {
      value *= 2;
      if (value > 9) value -= 9;
    }
    sum += value;
  }
  return sum % 10 === 0;
}

// "4111111111111111" → "4111 1111 1111 1111"; Amex uses 4-6-5.
export function formatCardNumber(cardNumber: string, network: CardNetwork | null = detectNetwork(cardNumber)): string {
  const digits = digitsOnly(cardNumber).slice(0, 19);
  if (network === CardNetwork.Amex) {
    return [digits.slice(0, 4), digits.slice(4, 10), digits.slice(10, 15)].filter(Boolean).join(' ');
  }
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

// What the user types in the expiry field: digits become "MM/YY".
export function formatExpiryInput(text: string): string {
  const digits = digitsOnly(text).slice(0, 4);
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
}

export function isValidExpiry(expiry: string): boolean {
  const match = /^(\d{2})\/(\d{2})$/.exec(expiry);
  if (!match) return false;
  const month = Number(match[1]);
  return month >= 1 && month <= 12;
}

// True when the card expired before the month of `now`.
export function isExpired(expiry: string | null, now: number): boolean {
  if (!expiry || !isValidExpiry(expiry)) return false;
  const [month, year] = expiry.split('/').map(Number);
  const date = new Date(now);
  const current = (date.getFullYear() % 100) * 12 + date.getMonth();
  return year * 12 + (month - 1) < current;
}

export function isValidIfsc(ifsc: string): boolean {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc);
}

export function isValidUpiId(upiId: string): boolean {
  return /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.]{1,63}$/.test(upiId);
}

export function lastFour(number: string): string | null {
  const digits = digitsOnly(number);
  return digits.length >= 4 ? digits.slice(-4) : null;
}

// "•••• 4321" for lists; full numbers show only after Face ID.
export function maskedNumber(last4: string | null): string {
  return last4 ? `•••• ${last4}` : '';
}

// A short name for pickers and history: "HDFC Regalia ·4321".
export function shortLabel(method: Pick<PaymentMethod, 'label' | 'last4'>): string {
  return method.last4 ? `${method.label} ·${method.last4}` : method.label;
}

// The shortest name for a pill: the bank's first word and the last digits,
// "HDFC ·1111"; UPI and cash keep their name.
export function pillLabel(method: Pick<PaymentMethod, 'label' | 'issuer' | 'last4'>): string {
  const bank = method.issuer.trim().split(/\s+/)[0];
  if (method.last4) return `${bank || method.label} ·${method.last4}`;
  return method.label;
}

// The label the editor suggests when the user leaves the name empty.
export function suggestedLabel(kind: PaymentKind, issuer: string): string {
  const bank = issuer.trim();
  switch (kind) {
    case PaymentKind.CreditCard:
      return bank ? `${bank} Credit Card` : 'Credit Card';
    case PaymentKind.DebitCard:
      return bank ? `${bank} Debit Card` : 'Debit Card';
    case PaymentKind.BankAccount:
      return bank ? `${bank} Account` : 'Bank Account';
    case PaymentKind.Upi:
      return bank ? `${bank} UPI` : 'UPI';
    default:
      return 'Cash';
  }
}

// The bold first line of the share message. It names the bank and the kind
// of method, never the name the user gave it in Kharcha.
function shareTitle(method: PaymentMethod): string {
  const bank = method.issuer.trim();
  if (method.kind === PaymentKind.BankAccount) return bank ? `${bank} account` : 'Bank account';
  const network = method.network && method.network !== CardNetwork.Other ? NETWORK_LABELS[method.network] : '';
  const title = [bank, network, KIND_LABELS[method.kind].toLowerCase()].filter(Boolean).join(' ');
  return title.charAt(0).toUpperCase() + title.slice(1);
}

// The text sent over WhatsApp or the share sheet. It holds everything the
// other person needs to pay with this method, the CVV included (the user's
// choice). The PIN, the bill dates, the note and the benefits never go in.
// Empty lines are left out.
export function buildShareText(method: PaymentMethod, secret: PaymentSecret | null): string {
  const lines: string[] = [];
  const add = (name: string, value: string | null | undefined) => {
    if (value && value.trim()) lines.push(`${name}: ${value.trim()}`);
  };
  switch (method.kind) {
    case PaymentKind.CreditCard:
    case PaymentKind.DebitCard:
      lines.push(`*${shareTitle(method)}*`, '');
      add('Name on card', method.holderName);
      add('Card number', secret?.number ? formatCardNumber(secret.number, method.network) : null);
      add('Expiry', method.expiry);
      add('CVV', secret?.cvv);
      break;
    case PaymentKind.BankAccount:
      lines.push(`*${shareTitle(method)}*`, '');
      add('Account holder', method.holderName);
      add('Account number', secret?.number);
      add('IFSC', method.ifsc);
      add('Bank', method.issuer);
      break;
    case PaymentKind.Upi:
      lines.push('*UPI*', '');
      add('UPI ID', method.upiId);
      add('Name', method.holderName);
      break;
    case PaymentKind.Cash:
      lines.push(method.label);
      break;
  }
  return lines.join('\n').trim();
}

// The last 4 digits of the card or account that a bank SMS names, for
// example "Card XX9876", "A/c XXXXXX1234", "a/c *5678", "card ending 4321".
// Returns each distinct group of 4 digits found, in order.
const SMS_DIGIT_PATTERNS = [
  /(?:\b(?:a\/c|ac|acct|account|card|cc)\b(?:\s*(?:no\.?|number|num))?\s*(?:ending(?:\s+(?:with|in))?\s*)?[:\s.(-]*)(?:[x*•]+\s*)?(\d{4,5})\b/gi,
  /\b[x*•]{1,12}\s?(\d{4,5})\b/gi,
  /\bending(?:\s+(?:with|in))?\s+(\d{4,5})\b/gi,
];

export function smsCardDigits(sms: string): string[] {
  const found: string[] = [];
  for (const pattern of SMS_DIGIT_PATTERNS) {
    for (const match of sms.matchAll(pattern)) {
      const digits = match[1]?.slice(-4); // Amex SMS show 5 digits
      if (digits && !found.includes(digits)) found.push(digits);
    }
  }
  return found;
}

// The one saved card or account whose last 4 digits the SMS names. When no
// method or more than one method matches, there is no match.
export function matchSmsPaymentMethod(sms: string, methods: Pick<PaymentMethod, 'id' | 'kind' | 'last4'>[]): string | null {
  const digits = smsCardDigits(sms);
  if (digits.length === 0) return null;
  const matches = methods.filter((method) => method.last4 !== null && method.kind !== PaymentKind.Upi && digits.includes(method.last4));
  return matches.length === 1 ? (matches[0]?.id ?? null) : null;
}
