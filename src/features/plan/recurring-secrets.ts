import * as SecureStore from 'expo-secure-store';

// The full loan or account number of a recurring payment, in the iOS
// Keychain (one item per payment). The database keeps only the last 4. The
// app asks for Face ID itself before it shows, copies or shares the number,
// as for payment methods (payment-unlock.ts).

const OPTIONS: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED };

function keyFor(recurringId: string): string {
  return `plan.${recurringId}`;
}

export async function getAccountNumber(recurringId: string): Promise<string | null> {
  return SecureStore.getItemAsync(keyFor(recurringId), OPTIONS);
}

// An empty number removes it.
export async function setAccountNumber(recurringId: string, number: string): Promise<void> {
  if (!number) {
    await SecureStore.deleteItemAsync(keyFor(recurringId), OPTIONS);
    return;
  }
  await SecureStore.setItemAsync(keyFor(recurringId), number, OPTIONS);
}

// Letters and digits only: "50100 1234 7781" → "5010012347781".
export function cleanAccountNumber(text: string): string {
  return text.replace(/[^0-9a-z]/gi, '').toUpperCase();
}

export function lastFourOf(number: string): string | null {
  return number.length >= 4 ? number.slice(-4) : null;
}
