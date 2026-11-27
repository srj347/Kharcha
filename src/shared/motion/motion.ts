import { FadeIn, FadeInDown, FadeOut, LinearTransition, type WithSpringConfig } from 'react-native-reanimated';

// Kharcha's motion values. Every animation in the app uses one of these, so
// the whole app moves the same way.
//
// Rules: motion explains a change (if nothing changed, nothing moves); a value
// moves from its old number to its new one, never again from zero; springs do
// not bounce, except the moment an expense is saved.
//
// A spring's `duration` is the time it feels like (as in SwiftUI). It comes to
// rest at about 1.5 times that. Every spring and layout animation follows the
// system Reduce Motion setting and jumps to its end when it is on.
export const SPRING = {
  // A finger on a button.
  press: { duration: 120, dampingRatio: 1 },
  // Toggles and swapped text.
  quick: { duration: 200, dampingRatio: 1 },
  // Rows added or removed, layout changes, content that enters.
  standard: { duration: 350, dampingRatio: 1 },
  // A bar or a number that changes value.
  data: { duration: 500, dampingRatio: 1 },
  // The one moment with a small bounce: an expense is saved.
  saved: { duration: 400, dampingRatio: 0.8 },
} as const satisfies Record<string, WithSpringConfig>;

// Content that enters moves this far, no more.
const RISE = 8;
const STAGGER_MS = 30;
const MAX_STAGGERED = 5;
const EXIT_MS = 150;

// Fades in and rises a little. `index` staggers a short list; items after the
// fifth come in with the fifth.
export function enter(index = 0) {
  return FadeInDown.springify(SPRING.standard.duration)
    .dampingRatio(1)
    .withInitialValues({ opacity: 0, transform: [{ translateY: RISE }] })
    .delay(Math.min(index, MAX_STAGGERED - 1) * STAGGER_MS);
}

// An expense that was just saved: it drops into the top of a list with the
// app's one small bounce, while the rows below it move down.
export function landed() {
  return FadeInDown.springify(SPRING.saved.duration)
    .dampingRatio(SPRING.saved.dampingRatio)
    .withInitialValues({ opacity: 0, transform: [{ translateY: -RISE }] });
}

// Fades in, with no movement: swapped text, a status chip.
export function fadeIn() {
  return FadeIn.springify(SPRING.quick.duration).dampingRatio(1);
}

// Leaving is faster than coming.
export function exit() {
  return FadeOut.duration(EXIT_MS);
}

// Siblings slide to their new place when a row is added or removed.
export function layout() {
  return LinearTransition.springify(SPRING.standard.duration).dampingRatio(1);
}
