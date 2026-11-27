import * as LocalAuthentication from 'expo-local-authentication';

// Errors that mean the iPhone has no Face ID, Touch ID or passcode set up.
// Then anyone holding the phone can open it anyway, so the app does not block.
const NO_LOCK_ERRORS = new Set(['not_enrolled', 'passcode_not_set', 'not_available']);

// Asks for Face ID (or the passcode) before full numbers are shown, copied or
// shared. Returns true when the user may continue.
export async function unlockPaymentDetails(reason: string): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: 'Cancel' });
  if (result.success) return true;
  return NO_LOCK_ERRORS.has(result.error);
}
