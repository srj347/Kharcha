import { getSetting, setSetting } from '@/db/app-settings.repo';
import { getDefaultPaymentMethodId, listPaymentMethods } from '@/db/payment-methods.repo';
import { PaymentKind, type PaymentMethod } from '@/db/types';

import type { Payee } from './split-format';

// The UPI ID that friends pay to. The user picks one on the Split tab; until
// then it is the default payment method when that is UPI, else the first UPI
// method.
const KEY = 'split.upiMethodId';

export function listUpiMethods(): PaymentMethod[] {
  return listPaymentMethods().filter((method) => method.kind === PaymentKind.Upi && Boolean(method.upiId));
}

export function getCollectMethod(): PaymentMethod | null {
  const methods = listUpiMethods();
  const chosen = getSetting(KEY);
  const defaultId = getDefaultPaymentMethodId();
  return methods.find((method) => method.id === chosen) ?? methods.find((method) => method.id === defaultId) ?? methods[0] ?? null;
}

export function setCollectMethod(id: string): void {
  setSetting(KEY, id);
}

export function toPayee(method: PaymentMethod | null): Payee | null {
  if (!method?.upiId) return null;
  return { upiId: method.upiId, name: method.holderName.trim() || null };
}
