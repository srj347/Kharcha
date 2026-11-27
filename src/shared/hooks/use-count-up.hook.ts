import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

const DURATION_MS = 700;

function easeOutCubic(progress: number): number {
  return 1 - (1 - progress) ** 3;
}

// A number that rolls from its last value to `target`, so a change in an
// amount is easy to see. Shows `target` at once when Reduce Motion is on.
export function useCountUp(target: number, from = 0): number {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(reduceMotion ? target : from);
  const startValue = useRef(reduceMotion ? target : from);

  useEffect(() => {
    if (reduceMotion) {
      startValue.current = target;
      setShown(target);
      return;
    }
    const begin = startValue.current;
    const startedAt = Date.now();
    let frame = requestAnimationFrame(function step() {
      const progress = Math.min(1, (Date.now() - startedAt) / DURATION_MS);
      const value = Math.round(begin + (target - begin) * easeOutCubic(progress));
      startValue.current = value;
      setShown(value);
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [reduceMotion, target]);

  return shown;
}
