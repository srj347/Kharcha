import type { ReactNode } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { SPRING } from '@/shared/motion/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
const PRESSED_SCALE = 0.97;

interface PressableScaleProps {
  children: ReactNode;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

// A button that sinks a little under the finger and springs back.
export function PressableScale({ children, onPress, onLongPress, accessibilityLabel, accessibilityHint, disabled, style }: PressableScaleProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));

  return (
    <AnimatedPressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      disabled={disabled}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => {
        scale.set(withSpring(PRESSED_SCALE, SPRING.press));
      }}
      onPressOut={() => {
        scale.set(withSpring(1, SPRING.press));
      }}
      style={[style, animatedStyle]}>
      {children}
    </AnimatedPressable>
  );
}
