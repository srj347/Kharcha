import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { useColorScheme, View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import type { CategoryTint } from '@/db/types';
import { toCategorySymbol } from '@/shared/constants/category-icons';
import { tintSchemes } from '@/shared/styles/tokens';

import { styles } from './progress-ring.styles';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface ProgressRingProps {
  fraction: number; // 0 to 1
  icon: string;
  tint: CategoryTint;
  size?: number;
}

// How much of a future expense is set aside, drawn round its icon.
export function ProgressRing({ fraction, icon, tint, size = 52 }: ProgressRingProps) {
  const reduceMotion = useReducedMotion();
  const stroke = Math.max(4, size / 11);
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const target = Math.min(1, Math.max(0, fraction));
  const progress = useSharedValue(reduceMotion ? target : 0);

  useEffect(() => {
    progress.set(reduceMotion ? target : withDelay(150, withTiming(target, { duration: 800, easing: Easing.out(Easing.cubic) })));
  }, [progress, reduceMotion, target]);

  const animatedProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - progress.get()) }));
  const [background, foreground] = tintSchemes[tint][useColorScheme() === 'dark' ? 'dark' : 'light'];

  return (
    <View style={[styles.ring, { width: size, height: size }]} accessible={false}>
      <Svg width={size} height={size} style={styles.svg}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={background} strokeWidth={stroke} fill="none" />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={foreground}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          animatedProps={animatedProps}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      <SymbolView name={toCategorySymbol(icon)} size={size * 0.38} tintColor={foreground} />
    </View>
  );
}
