import { useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';

import { SPRING } from './motion';

// About how long a sheet or a screen above takes to close. iOS sends the
// screen below no event when a sheet over it closes, so a change waits this
// long after the screen is focused again.
const SETTLE_MS = 350;

// The value the user last saw. While the screen is hidden (another tab is
// open, or a sheet is on top), it keeps the old value. So a change made
// elsewhere, such as a new expense, moves on screen when the user can see it.
export function useSeenValue<T>(value: T): T {
  const focused = useIsFocused();
  const [settled, setSettled] = useState(focused);
  const [seen, setSeen] = useState(value);

  if (!focused && settled) setSettled(false);
  useEffect(() => {
    if (!focused) return;
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [focused]);

  if (settled && !Object.is(seen, value)) setSeen(value);
  return settled ? value : seen;
}

// A number for an animated style. It starts at `target` with no animation,
// and springs to each new value the user sees.
export function useSpringValue(target: number): SharedValue<number> {
  const seen = useSeenValue(target);
  const value = useSharedValue(seen);
  useEffect(() => {
    value.set(withSpring(seen, SPRING.data));
  }, [seen, value]);
  return value;
}
