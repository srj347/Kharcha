import * as SecureStore from 'expo-secure-store';

import type { PaymentSecret } from './payment-format';

// Full card and account numbers, the CVV and the card PIN live in the iOS Keychain, one
// item per payment method. The app asks for Face ID itself before it reads
// them (payment-unlock.ts). SecureStore's own `requireAuthentication` is not
// used: a change to the enrolled faces makes those items unreadable.
//
// WHEN_UNLOCKED (not "this device only"): the item can come back with an
// encrypted backup. If it does not (a new iPhone), the screens show that the
// number is missing and ask for it again.
export interface SecretStore {
  get(methodId: string): Promise<PaymentSecret | null>;
  set(methodId: string, secret: PaymentSecret): Promise<void>;
  remove(methodId: string): Promise<void>;
}

function keyFor(methodId: string): string {
  return `payment.${methodId}`;
}

const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED };

function parse(raw: string | null): PaymentSecret | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null) return null;
    const { number, cvv, pin } = value as { number?: unknown; cvv?: unknown; pin?: unknown };
    return {
      number: typeof number === 'string' ? number : undefined,
      cvv: typeof cvv === 'string' ? cvv : undefined,
      pin: typeof pin === 'string' ? pin : undefined,
    };
  } catch {
    return null;
  }
}

const keychainStore: SecretStore = {
  async get(methodId) {
    return parse(await SecureStore.getItemAsync(keyFor(methodId), OPTIONS));
  },
  async set(methodId, secret) {
    if (!secret.number && !secret.cvv && !secret.pin) {
      await SecureStore.deleteItemAsync(keyFor(methodId), OPTIONS);
      return;
    }
    await SecureStore.setItemAsync(keyFor(methodId), JSON.stringify(secret), OPTIONS);
  },
  async remove(methodId) {
    await SecureStore.deleteItemAsync(keyFor(methodId), OPTIONS);
  },
};

let current: SecretStore = keychainStore;

export function secretStore(): SecretStore {
  return current;
}

// Tests replace the Keychain with an in-memory store.
export function setSecretStore(store: SecretStore): void {
  current = store;
}
