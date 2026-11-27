import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { SPRING } from '@/shared/motion/motion';
import { useSeenValue } from '@/shared/motion/use-seen-value.hook';

function easeOutCubic(progress: number): number {
  return 1 - (1 - progress) ** 3;
}

// An amount in paise that rolls from the value the user last saw to `target`, so a
// change in an amount is easy to see. On first show it is already at
// `target`: the number is the answer, so it does not count up from zero.
// Shows `target` at once when Reduce Motion is on.
export function useCountUp(target: number): number {
  const reduceMotion = useReducedMotion();
  const seen = useSeenValue(target);
  const [shown, setShown] = useState(seen);
  const startValue = useRef(seen);

  useEffect(() => {
    if (reduceMotion || startValue.current === seen) {
      startValue.current = seen;
      setShown(seen);
      return;
    }
    const begin = startValue.current;
    const startedAt = Date.now();
    let frame = requestAnimationFrame(function step() {
      const progress = Math.min(1, (Date.now() - startedAt) / SPRING.data.duration);
      // Whole rupees while rolling, so no paise flash by; the exact amount at the end.
      const value = progress < 1 ? Math.round((begin + (seen - begin) * easeOutCubic(progress)) / 100) * 100 : seen;
      startValue.current = value;
      setShown(value);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [reduceMotion, seen]);

  return shown;
}
