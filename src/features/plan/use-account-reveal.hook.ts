import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { unlockPaymentDetails } from '@/features/payments/payment-unlock';

import { getAccountNumber } from './recurring-secrets';

const AUTO_LOCK_MS = 60_000;

// The full loan or account number after Face ID. It hides again after a
// minute, when the screen loses focus, and when the app leaves the
// foreground (so the app switcher shows no number).
export function useAccountReveal(recurringId: string) {
  const [number, setNumber] = useState<string | null>(null);
  const authenticating = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const lock = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setNumber(null);
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' && !authenticating.current) lock();
    });
    return () => {
      subscription.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [lock]);

  useFocusEffect(useCallback(() => lock, [lock]));

  // Resolves to the number, '' when none is saved, or null when the user
  // cancelled Face ID.
  const unlock = useCallback(
    async (reason: string): Promise<string | null> => {
      if (number !== null) return number;
      authenticating.current = true;
      try {
        if (!(await unlockPaymentDetails(reason))) return null;
      } finally {
        authenticating.current = false;
      }
      const loaded = (await getAccountNumber(recurringId)) ?? '';
      setNumber(loaded);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(lock, AUTO_LOCK_MS);
      return loaded;
    },
    [lock, number, recurringId],
  );

  return { number, unlock };
}
