import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { PaymentSecret } from './payment-format';
import { secretStore } from './payment-secrets';
import { unlockPaymentDetails } from './payment-unlock';

const AUTO_LOCK_MS = 60_000;
const PIN_SHOWN_MS = 15_000;

// Full numbers stay hidden until Face ID. They hide again after a minute, when
// the screen loses focus, and when the app leaves the foreground (so the app
// switcher picture shows no number).
//
// The card PIN is stricter: every look needs its own Face ID, even when the
// number is already shown, and it hides again after 15 seconds.
export function usePaymentReveal(methodId: string) {
  const [secret, setSecret] = useState<PaymentSecret | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [pin, setPin] = useState<string | null>(null);
  const [hasPin, setHasPin] = useState(false);
  const authenticating = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lock = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    if (pinTimer.current) clearTimeout(pinTimer.current);
    timer.current = null;
    pinTimer.current = null;
    setUnlocked(false);
    setSecret(null);
    setPin(null);
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      // The Face ID sheet itself makes the app inactive for a moment.
      if (state !== 'active' && !authenticating.current) lock();
    });
    return () => {
      subscription.remove();
      if (timer.current) clearTimeout(timer.current);
      if (pinTimer.current) clearTimeout(pinTimer.current);
    };
  }, [lock]);

  // On focus (also after the editor closes), check whether a PIN is saved.
  // Only the yes or no is kept, not the PIN.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      secretStore()
        .get(methodId)
        .then((stored) => {
          if (active) setHasPin(Boolean(stored?.pin));
        })
        .catch((error: unknown) => console.warn('[payments] could not read the Keychain', error));
      return () => {
        active = false;
        lock();
      };
    }, [lock, methodId]),
  );

  const authenticate = useCallback(async (reason: string): Promise<boolean> => {
    authenticating.current = true;
    try {
      return await unlockPaymentDetails(reason);
    } finally {
      authenticating.current = false;
    }
  }, []);

  // Resolves to the secret when the user may see it, or null when they
  // cancelled Face ID. A method with no stored secret resolves to {}.
  const unlock = useCallback(
    async (reason: string): Promise<PaymentSecret | null> => {
      if (unlocked) return secret ?? {};
      if (!(await authenticate(reason))) return null;
      const loaded = (await secretStore().get(methodId)) ?? {};
      setSecret(loaded);
      setUnlocked(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(lock, AUTO_LOCK_MS);
      return loaded;
    },
    [authenticate, lock, methodId, secret, unlocked],
  );

  // Shows the PIN for 15 seconds. Always asks for Face ID first.
  const revealPin = useCallback(async (): Promise<boolean> => {
    if (!(await authenticate('Show card PIN'))) return false;
    const loaded = await secretStore().get(methodId);
    if (!loaded?.pin) return false;
    setPin(loaded.pin);
    if (pinTimer.current) clearTimeout(pinTimer.current);
    pinTimer.current = setTimeout(() => setPin(null), PIN_SHOWN_MS);
    return true;
  }, [authenticate, methodId]);

  const hidePin = useCallback(() => {
    if (pinTimer.current) clearTimeout(pinTimer.current);
    pinTimer.current = null;
    setPin(null);
  }, []);

  return { unlocked, secret, unlock, lock, pin, hasPin, revealPin, hidePin };
}
