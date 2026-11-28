import { DatePicker, Host } from '@expo/ui/swift-ui';
import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Switch, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { colors } from '@/shared/styles/tokens';
import { dayKey, fromDayKey } from '@/shared/utils/date';
import { formatAmountInput } from '@/shared/utils/money';

import { styles } from './plan-form.styles';

// Small form parts shared by the plan editors.

export function SectionLabel({ children }: { children: string }) {
  return <Text style={styles.label}>{children}</Text>;
}

export function Hint({ children, tone }: { children: ReactNode; tone?: 'error' }) {
  return <Text style={[styles.hint, tone === 'error' && styles.error]}>{children}</Text>;
}

interface AmountFieldProps {
  value: string;
  onChange: (text: string) => void;
  label: string;
  autoFocus?: boolean;
  prefix?: string;
}

// The big ₹ amount at the top of an editor.
export function AmountField({ value, onChange, label, autoFocus, prefix }: AmountFieldProps) {
  return (
    <View style={styles.amountCard}>
      <Text style={styles.amountLabel}>{label}</Text>
      <View style={styles.amountRow}>
        <Text style={styles.amountSymbol}>{prefix ?? '₹'}</Text>
        <TextInput
          value={value ? formatAmountInput(value) : ''}
          onChangeText={(text) => onChange(text.replace(/[^\d.]/g, ''))}
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          keyboardType="decimal-pad"
          maxLength={13}
          autoFocus={autoFocus}
          style={styles.amountInput}
          accessibilityLabel={label}
        />
      </View>
    </View>
  );
}

export interface ChipOption<T> {
  value: T;
  label: string;
  icon?: SFSymbol;
}

interface ChipsProps<T> {
  options: ChipOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
  label: string;
  wrap?: boolean;
}

// One choice from a few, as pills. Scrolls sideways unless `wrap`.
export function Chips<T extends string | number | null>({ options, selected, onSelect, label, wrap }: ChipsProps<T>) {
  const chips = options.map((option) => {
    const active = option.value === selected;
    return (
      <Pressable
        key={String(option.value)}
        accessibilityRole="radio"
        accessibilityLabel={`${label}: ${option.label}`}
        accessibilityState={{ selected: active }}
        onPress={() => {
          void Haptics.selectionAsync();
          onSelect(option.value);
        }}
        style={[styles.chip, active && styles.chipActive]}>
        {option.icon ? <SymbolView name={option.icon} size={14} tintColor={active ? colors.onAccent : colors.textMuted} /> : null}
        <Text style={[styles.chipText, active && styles.chipTextActive]}>{option.label}</Text>
      </Pressable>
    );
  });
  if (wrap) return <View style={styles.chipsWrap}>{chips}</View>;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow} style={styles.chipsScroll}>
      {chips}
    </ScrollView>
  );
}

export function Group({ children }: { children: ReactNode }) {
  return <View style={styles.group}>{children}</View>;
}

interface TextRowProps {
  label: string;
  value: string;
  onChange: (text: string) => void;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  first?: boolean;
  maxLength?: number;
  secure?: boolean;
  suffix?: string;
}

// "Lender   HDFC Bank" style row inside a group.
export function TextRow({ label, value, onChange, placeholder, keyboardType, first, maxLength = 60, secure, suffix }: TextRowProps) {
  return (
    <View style={styles.textRow}>
      {!first ? <View style={styles.divider} /> : null}
      <Text style={styles.rowLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType={keyboardType}
        maxLength={maxLength}
        secureTextEntry={secure}
        style={styles.rowInput}
        accessibilityLabel={label}
      />
      {suffix ? <Text style={styles.rowSuffix}>{suffix}</Text> : null}
    </View>
  );
}

interface SwitchRowProps {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  first?: boolean;
}

export function SwitchRow({ label, hint, value, onChange, first }: SwitchRowProps) {
  return (
    <View style={styles.switchRow}>
      {!first ? <View style={styles.divider} /> : null}
      <View style={styles.switchText}>
        <Text style={styles.switchLabel}>{label}</Text>
        {hint ? <Text style={styles.switchHint}>{hint}</Text> : null}
      </View>
      <Switch style={{ alignSelf: 'center' }} value={value} onValueChange={onChange} trackColor={{ true: colors.accent }} accessibilityLabel={label} />
    </View>
  );
}

interface DateRowProps {
  label: string;
  value: string; // day key
  onChange: (key: string) => void;
  first?: boolean;
}

export function DateRow({ label, value, onChange, first }: DateRowProps) {
  return (
    <View style={styles.switchRow}>
      {!first ? <View style={styles.divider} /> : null}
      <Text style={[styles.switchLabel, styles.switchText]}>{label}</Text>
      <Host matchContents>
        <DatePicker selection={fromDayKey(value)} displayedComponents={['date']} onDateChange={(date) => onChange(dayKey(date.getTime()))} />
      </Host>
    </View>
  );
}

interface ActionButtonProps {
  label: string;
  onPress: () => void;
  tone?: 'danger';
}

export function ActionButton({ label, onPress, tone }: ActionButtonProps) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.actionButton, pressed && styles.pressed]}>
      <Text style={[styles.actionText, tone === 'danger' && styles.dangerText]}>{label}</Text>
    </Pressable>
  );
}
