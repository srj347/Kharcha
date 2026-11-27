import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, type ReactNode } from 'react';
import { Text, View, type ColorValue } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { colors } from '@/shared/styles/tokens';

import { MOCK_FONT_SCALE, mockColors, styles } from './ios-mock.styles';

// Small drawn copies of iOS screens (Shortcuts, Settings) for the setup guides.
// They are pictures only: VoiceOver reads the step caption instead.

const fontScale = { maxFontSizeMultiplier: MOCK_FONT_SCALE };

// A pulsing ring that marks where to tap. Still when Reduce Motion is on.
// "around" draws only a large ring, to go around a round button.
export function TapHint({ around = false }: { around?: boolean }) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    progress.value = withRepeat(withTiming(1, { duration: 1200, easing: Easing.out(Easing.quad) }), -1, false);
  }, [progress, reduceMotion]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 0.8 : 1 - progress.value,
    transform: [{ scale: reduceMotion ? 1 : 0.6 + progress.value * 0.8 }],
  }));

  return (
    <View style={around ? styles.tapHintAround : styles.tapHint} pointerEvents="none">
      <Animated.View style={[styles.tapRing, around && styles.tapRingAround, ringStyle]} />
      {around ? null : <View style={styles.tapDot} />}
    </View>
  );
}

// An arrow that moves left, to show that the bar must be swiped.
export function SwipeHint({ label }: { label: string }) {
  const reduceMotion = useReducedMotion();
  const offset = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) return;
    offset.value = withRepeat(withSequence(withTiming(-10, { duration: 600 }), withTiming(0, { duration: 600 })), -1, false);
  }, [offset, reduceMotion]);

  const arrowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  return (
    <View style={styles.swipeHint}>
      <Animated.View style={arrowStyle}>
        <SymbolView name="arrow.left" size={14} tintColor={mockColors.blue} />
      </Animated.View>
      <Text {...fontScale} style={styles.swipeText}>
        {label}
      </Text>
    </View>
  );
}

export function MockScreen({ children }: { children: ReactNode }) {
  return (
    <View style={styles.screen} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {children}
    </View>
  );
}

export function MockTopBar({ left, title, right }: { left?: ReactNode; title?: string; right?: ReactNode }) {
  return (
    <View style={styles.topBar}>
      <View style={styles.topBarSide}>{left}</View>
      {title ? (
        <Text {...fontScale} style={styles.smallTitle} numberOfLines={1}>
          {title}
        </Text>
      ) : null}
      <View style={styles.topBarSide}>{right}</View>
    </View>
  );
}

export function MockCircleButton({ symbol, target = false }: { symbol: SFSymbol; target?: boolean }) {
  return (
    <View style={[styles.circleButton, target && styles.circleButtonBlue]}>
      <SymbolView name={symbol} size={14} weight="semibold" tintColor={target ? '#FFFFFF' : colors.text} />
      {target ? <TapHint around /> : null}
    </View>
  );
}

export function MockPillButton({ label }: { label: string }) {
  return (
    <View style={styles.pillButton}>
      <Text {...fontScale} style={styles.pillButtonText}>
        {label}
      </Text>
    </View>
  );
}

export function MockLargeTitle({ text }: { text: string }) {
  return (
    <Text {...fontScale} style={styles.largeTitle}>
      {text}
    </Text>
  );
}

export function MockGroup({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>;
}

interface RowProps {
  label: string;
  subtitle?: string;
  value?: string;
  symbol?: SFSymbol;
  symbolColor?: ColorValue;
  // A Settings-style row: the symbol sits on a coloured square, the value is
  // grey and a chevron ends the row.
  settings?: boolean;
  appIcon?: boolean;
  checked?: boolean;
  target?: boolean;
  dim?: boolean;
  first?: boolean;
}

export function MockRow({ label, subtitle, value, symbol, symbolColor, settings, appIcon, checked, target, dim, first }: RowProps) {
  return (
    <View style={[styles.row, target && styles.target, dim && styles.dim]}>
      {!first && !target ? <View style={styles.rowDivider} /> : null}
      {appIcon ? (
        <View style={styles.appIcon}>
          <SymbolView name="indianrupeesign" size={13} weight="bold" tintColor="#FFFFFF" />
        </View>
      ) : null}
      {symbol && settings ? (
        <View style={[styles.appIcon, { backgroundColor: symbolColor ?? mockColors.blue }]}>
          <SymbolView name={symbol} size={13} weight="semibold" tintColor="#FFFFFF" />
        </View>
      ) : null}
      {symbol && !settings ? <SymbolView name={symbol} size={18} tintColor={symbolColor ?? mockColors.blue} /> : null}
      <View style={styles.rowText}>
        <Text {...fontScale} style={styles.rowLabel} numberOfLines={2}>
          {label}
        </Text>
        {subtitle ? (
          <Text {...fontScale} style={styles.rowSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text {...fontScale} style={settings ? styles.rowValueMuted : styles.rowValue}>
          {value}
        </Text>
      ) : null}
      {checked ? <SymbolView name="checkmark" size={14} weight="semibold" tintColor={mockColors.blue} /> : null}
      {target ? <TapHint /> : null}
      {settings && !target ? <SymbolView name="chevron.right" size={11} weight="semibold" tintColor={colors.textMuted} /> : null}
    </View>
  );
}

export function MockSectionHeader({ text }: { text: string }) {
  return (
    <Text {...fontScale} style={styles.sectionHeader}>
      {text}
    </Text>
  );
}

// The back of an iPhone with a tap marker in the middle, for Back Tap.
export function MockPhoneBack({ label }: { label: string }) {
  return (
    <View style={styles.phoneArea}>
      <View style={styles.phoneBack}>
        <View style={styles.cameraBump}>
          <View style={styles.lens} />
          <View style={styles.lens} />
          <View style={styles.lens} />
        </View>
        <View style={styles.phoneCenter}>
          <View style={styles.tapAnchor}>
            <View style={[styles.tapDot, styles.phoneTapDot]} />
            <TapHint around />
          </View>
        </View>
      </View>
      <Text {...fontScale} style={styles.swipeText}>
        {label}
      </Text>
    </View>
  );
}

export function MockTile({ symbol, label, target = false }: { symbol: SFSymbol; label: string; target?: boolean }) {
  return (
    <View style={[styles.tile, target && styles.target]}>
      <View style={styles.tileHeader}>
        <SymbolView name={symbol} size={20} tintColor={colors.textMuted} />
        {target ? <TapHint /> : null}
      </View>
      <Text {...fontScale} style={styles.tileText}>
        {label}
      </Text>
    </View>
  );
}

export function MockSearchField({ text }: { text: string }) {
  return (
    <View style={styles.searchField}>
      <SymbolView name="magnifyingglass" size={14} tintColor={colors.textMuted} />
      <Text {...fontScale} style={styles.searchText}>
        {text}
      </Text>
    </View>
  );
}

// The Kharcha action as Shortcuts shows it: "Read <input> with Kharcha".
export function MockAction({ input, target = false }: { input: 'empty' | 'set'; target?: boolean }) {
  const set = input === 'set';
  return (
    <View style={styles.action}>
      <View style={styles.appIcon}>
        <SymbolView name="indianrupeesign" size={13} weight="bold" tintColor="#FFFFFF" />
      </View>
      <Text {...fontScale} style={styles.actionWord}>
        Read
      </Text>
      <View style={[styles.token, set && styles.tokenSet, target && styles.target]}>
        {set ? <SymbolView name="gearshape.2" size={12} tintColor={mockColors.blue} /> : null}
        <Text {...fontScale} style={set ? styles.tokenSetText : styles.tokenText}>
          {set ? 'Shortcut Input' : 'Message'}
        </Text>
      </View>
      <Text {...fontScale} style={styles.actionWord}>
        with Kharcha
      </Text>
    </View>
  );
}

// The bar above the keyboard. "Shortcut Input" is off screen to the right.
export function MockKeyboardBar() {
  return (
    <View style={styles.keyboardArea}>
      <SwipeHint label="Swipe the bar left" />
      <View style={styles.keyboardBar}>
        <View style={[styles.barItem, styles.dim]}>
          <Text {...fontScale} style={styles.barText}>
            …
          </Text>
        </View>
        <View style={styles.barItem}>
          <Text {...fontScale} style={styles.barText}>
            Device Details
          </Text>
        </View>
        <View style={[styles.barItem, styles.target]}>
          <SymbolView name="gearshape.2" size={12} tintColor={mockColors.blue} />
          <Text {...fontScale} style={[styles.barText, styles.barTextTarget]}>
            Shortcut Input
          </Text>
          <TapHint />
        </View>
      </View>
    </View>
  );
}
