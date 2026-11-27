import { createPaymentMethod, getPaymentMethod, removePaymentMethod, updatePaymentMethod, type PaymentMethodInput } from '@/db/payment-methods.repo';
import type { PaymentMethod } from '@/db/types';

import { lastFour, type PaymentSecret } from './payment-format';
import { secretStore } from './payment-secrets';

// Saves the row and its Keychain secret together. When the Keychain write
// fails for a new method, the row is removed again, so no card exists
// without its number. `secret` undefined keeps the stored secret.
export async function savePaymentMethod(existingId: string | null, input: PaymentMethodInput, secret?: PaymentSecret): Promise<PaymentMethod> {
  const values = secret?.number ? { ...input, last4: lastFour(secret.number) } : input;
  if (existingId) {
    updatePaymentMethod(existingId, values);
    if (secret) await secretStore().set(existingId, secret);
    const updated = getPaymentMethod(existingId);
    if (!updated) throw new Error('Payment method was not saved.');
    return updated;
  }
  const created = createPaymentMethod(values);
  if (secret) {
    try {
      await secretStore().set(created.id, secret);
    } catch (error: unknown) {
      removePaymentMethod(created.id);
      throw error;
    }
  }
  return created;
}

// Removes the row (or archives it, when expenses use it) and the secret.
// Attachment files are removed by the caller (native file system).
export async function deletePaymentMethod(id: string): Promise<void> {
  removePaymentMethod(id);
  await secretStore().remove(id);
}
