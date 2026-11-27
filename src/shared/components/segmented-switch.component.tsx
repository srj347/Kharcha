import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';

import { colors } from '@/shared/styles/tokens';

import { styles } from './segmented-switch.styles';

const SPRING = { damping: 20, stiffness: 260, mass: 0.8 };
const PADDING = 3;

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  icon?: SFSymbol;
}

interface SegmentedSwitchProps<T extends string> {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
}

// An iOS-style switch between two or three views. The white thumb springs
// to the chosen segment, with a selection haptic.
export function SegmentedSwitch<T extends string>({ options, value, onChange, accessibilityLabel }: SegmentedSwitchProps<T>) {
  const reduceMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  const segment = width > 0 ? (width - PADDING * 2) / options.length : 0;
  const offset = useSharedValue(index * segment);

  useEffect(() => {
    offset.set(reduceMotion ? index * segment : withSpring(index * segment, SPRING));
  }, [index, offset, reduceMotion, segment]);

  const thumbStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.get() }] }));

  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      style={styles.track}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      {segment > 0 ? <Animated.View style={[styles.thumb, { width: segment }, thumbStyle]} /> : null}
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            onPress={() => {
              if (active) return;
              void Haptics.selectionAsync();
              onChange(option.value);
            }}
            style={styles.segment}>
            {option.icon ? <SymbolView name={option.icon} size={14} weight="semibold" tintColor={active ? colors.text : colors.textMuted} /> : null}
            <Text style={[styles.label, active && styles.labelActive]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
