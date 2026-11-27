import { getDefaultPaymentMethodId, listPaymentMethods } from '@/db/payment-methods.repo';
import { PaymentKind, type PaymentMethod } from '@/db/types';
import type { PaymentHint } from '@/features/extract/extraction.types';

import { isCard, KIND_LABELS, matchSmsPaymentMethod, NETWORK_LABELS, smsCardDigits } from './payment-format';

function describe(method: PaymentMethod): string {
  const parts = [KIND_LABELS[method.kind].toLowerCase()];
  if (method.issuer) parts.push(method.issuer);
  if (isCard(method.kind) && method.network) parts.push(NETWORK_LABELS[method.network]);
  return method.kind === PaymentKind.Cash ? 'paid in cash' : parts.join(', ');
}

// The saved payment methods the AI may choose from. Empty when the user saved
// none (only Cash counts as one too), so the model gets the measured prompt.
export function paymentHints(): PaymentHint[] {
  const methods = listPaymentMethods();
  if (methods.every((method) => method.kind === PaymentKind.Cash)) return [];
  return methods.map((method) => ({ id: method.id, name: method.label, description: describe(method) }));
}

// What a new expense gets: the method the sentence or SMS named, else the
// default from Settings, else none.
export function withDefaultPaymentMethod(named: string | null): string | null {
  return named ?? getDefaultPaymentMethodId();
}

// An SMS that shows card or account digits names its method: a saved one
// that matches, or none (a card the user has not saved, so the default would
// be wrong). Only an SMS with no digits gets the default.
export function smsPaymentMethodId(sms: string): string | null {
  if (smsCardDigits(sms).length === 0) return getDefaultPaymentMethodId();
  return matchSmsPaymentMethod(sms, listPaymentMethods());
}

// Only the method the SMS names by its digits, never the default. The plan
// uses it to match a debit to an EMI: a default card must not hide an EMI
// paid from a bank account.
export function smsNamedPaymentMethodId(sms: string): string | null {
  return smsCardDigits(sms).length === 0 ? null : matchSmsPaymentMethod(sms, listPaymentMethods());
}
