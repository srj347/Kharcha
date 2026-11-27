import { SymbolView } from 'expo-symbols';
import { Pressable } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { SPRING } from '@/shared/motion/motion';
import { colors } from '@/shared/styles/tokens';

import { styles } from './paid-check.styles';

interface PaidCheckProps {
  paid: boolean;
  name: string;
  onToggle: () => void;
}

// A round check: empty when unpaid, filled when paid. Tapping it flips it.
export function PaidCheck({ paid, name, onToggle }: PaidCheckProps) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: paid }}
      accessibilityLabel={paid ? `${name} has paid` : `Mark ${name} as paid`}
      onPress={onToggle}
      hitSlop={10}
      style={[styles.check, paid && styles.checkOn]}>
      {paid ? (
        <Animated.View entering={ZoomIn.springify(SPRING.saved.duration).dampingRatio(SPRING.saved.dampingRatio)}>
          <SymbolView name="checkmark" size={14} weight="bold" tintColor={colors.onAccent} />
        </Animated.View>
      ) : null}
    </Pressable>
  );
}
