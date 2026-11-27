import type { ReactNode } from 'react';
import { LayoutAnimationConfig } from 'react-native-reanimated';

// Wraps each screen of a stack. When a screen opens, the native push or sheet
// is the only motion: nothing inside it plays an entering animation. Rows
// added or removed after that still animate.
export function stillOnOpen({ children }: { children: ReactNode }) {
  return <LayoutAnimationConfig skipEntering>{children}</LayoutAnimationConfig>;
}
