import { SymbolView } from 'expo-symbols';
import { Pressable, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { common } from '@/features/split/split-common.styles';
import { enter, exit, layout } from '@/shared/motion/motion';
import { colors } from '@/shared/styles/tokens';
import { formatINR, paiseToInputText } from '@/shared/utils/money';

import { cleanAmount, type ExtraRow, type ItemRow } from './bill-form';
import { styles } from './bill-editor.styles';
import type { useBillForm } from './use-bill-form.hook';

interface AmountFieldProps {
  value: string;
  onChange: (text: string) => void;
  onFocus?: () => void;
  label: string;
  placeholder?: string;
  negative?: boolean;
  large?: boolean;
}

function AmountField({ value, onChange, onFocus, label, placeholder = '0', negative = false, large = false }: AmountFieldProps) {
  return (
    <View style={[styles.amountField, large && styles.totalField]}>
      <Text style={styles.rupee}>{negative ? '−₹' : '₹'}</Text>
      <TextInput
        value={value}
        onChangeText={(text) => onChange(cleanAmount(text))}
        onFocus={onFocus}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        keyboardType="decimal-pad"
        style={styles.amountInput}
        accessibilityLabel={label}
        selectTextOnFocus
      />
    </View>
  );
}

function RemoveButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={styles.remove}>
      <SymbolView name="xmark.circle.fill" size={18} tintColor={colors.textMuted} />
    </Pressable>
  );
}

function ItemLine({ item, index, last, form }: { item: ItemRow; index: number; last: boolean; form: ReturnType<typeof useBillForm> }) {
  const name = item.name.trim() || 'this item';
  return (
    <Animated.View entering={enter()} exiting={exit()} layout={layout()} style={styles.itemRow}>
      {index > 0 ? <View style={styles.divider} /> : null}
      <TextInput
        value={item.name}
        onChangeText={(text) => form.changeItem(item.key, { name: text })}
        onFocus={() => form.focusRow(item.key)}
        placeholder={last ? 'Add an item' : 'Item'}
        placeholderTextColor={colors.textMuted}
        style={styles.nameInput}
        maxLength={60}
        returnKeyType="next"
        accessibilityLabel={last ? 'New item name' : `Name of ${name}`}
      />
      <View style={styles.quantityField}>
        <Text style={styles.times}>×</Text>
        <TextInput
          value={item.quantityText}
          onChangeText={(text) => form.changeItem(item.key, { quantityText: text.replace(/\D/g, '').slice(0, 3) })}
          onFocus={() => form.focusRow(item.key)}
          placeholder="1"
          placeholderTextColor={colors.textMuted}
          keyboardType="number-pad"
          style={styles.quantityInput}
          accessibilityLabel={`Quantity of ${name}`}
          selectTextOnFocus
        />
      </View>
      <AmountField
        value={item.amountText}
        onChange={(text) => form.changeItem(item.key, { amountText: text })}
        onFocus={() => form.focusRow(item.key)}
        label={`Amount for ${name}`}
      />
      {last ? <View style={styles.remove} /> : <RemoveButton label={`Remove ${name}`} onPress={() => form.removeItem(item.key)} />}
    </Animated.View>
  );
}

function ExtraLine({ extra, index, form }: { extra: ExtraRow; index: number; form: ReturnType<typeof useBillForm> }) {
  const label = extra.label.trim() || (extra.negative ? 'discount' : 'charge');
  return (
    <Animated.View entering={enter()} exiting={exit()} layout={layout()} style={styles.itemRow}>
      {index > 0 ? <View style={styles.divider} /> : null}
      <TextInput
        value={extra.label}
        onChangeText={(text) => form.changeExtra(extra.key, { label: text })}
        placeholder={extra.negative ? 'Discount' : 'Tax or charge, like CGST'}
        placeholderTextColor={colors.textMuted}
        style={styles.nameInput}
        maxLength={40}
        accessibilityLabel={`Name of ${label}`}
      />
      <AmountField value={extra.amountText} onChange={(text) => form.changeExtra(extra.key, { amountText: text })} label={`Amount of ${label}`} negative={extra.negative} />
      <RemoveButton label={`Remove ${label}`} onPress={() => form.removeExtra(extra.key)} />
    </Animated.View>
  );
}

// Step 1: what is on the bill.
export function BillItems({ form }: { form: ReturnType<typeof useBillForm> }) {
  const { outcome } = form;
  const sum = outcome.ok ? outcome.totalPaise - outcome.roundOffPaise : null;
  return (
    <>
      <Text style={common.sectionTitle}>ITEMS</Text>
      <View style={common.group}>
        {form.items.map((item, index) => (
          <ItemLine key={item.key} item={item} index={index} last={index === form.items.length - 1} form={form} />
        ))}
      </View>

      <Text style={common.sectionTitle}>TAX, CHARGES AND DISCOUNTS</Text>
      {form.extras.length > 0 ? (
        <View style={common.group}>
          {form.extras.map((extra, index) => (
            <ExtraLine key={extra.key} extra={extra} index={index} form={form} />
          ))}
        </View>
      ) : null}
      <Animated.View layout={layout()} style={styles.addRow}>
        <Pressable accessibilityRole="button" onPress={() => form.addExtra()} style={({ pressed }) => [styles.addChip, pressed && styles.pressed]}>
          <SymbolView name="plus" size={13} weight="semibold" tintColor={colors.accent} />
          <Text style={styles.addChipText}>Tax or charge</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => form.addExtra('Discount', true)} style={({ pressed }) => [styles.addChip, pressed && styles.pressed]}>
          <SymbolView name="minus" size={13} weight="semibold" tintColor={colors.accent} />
          <Text style={styles.addChipText}>Discount</Text>
        </Pressable>
      </Animated.View>

      <Animated.View layout={layout()} style={styles.totalRow}>
        <Text style={styles.totalLabel}>Grand total on the bill</Text>
        <AmountField
          value={form.totalText}
          onChange={form.setTotalText}
          label="Grand total on the bill"
          placeholder={sum !== null ? paiseToInputText(sum) : '0'}
          large
        />
      </Animated.View>
      <Text style={styles.hint}>Leave it empty to use the items and charges as the total.</Text>

      <BillStatus message={outcome.ok ? totalLine(outcome.totalPaise, outcome.roundOffPaise) : outcome.message} ok={outcome.ok} quiet={form.isEmpty} />
    </>
  );
}

function totalLine(totalPaise: number, roundOffPaise: number): string {
  const roundOff = roundOffPaise === 0 ? '' : ` · round off of ${formatINR(roundOffPaise)} added`;
  return `Bill total ${formatINR(totalPaise)}${roundOff}`;
}

// `quiet`: nothing is typed yet, so a missing item is not an error.
export function BillStatus({ message, ok, quiet = false }: { message: string; ok: boolean; quiet?: boolean }) {
  const error = !ok && !quiet;
  return (
    <Animated.View layout={layout()} style={styles.status}>
      <SymbolView name={ok ? 'checkmark.circle.fill' : 'info.circle'} size={16} tintColor={ok ? colors.accent : error ? colors.danger : colors.textMuted} />
      <Text style={[styles.statusText, error && styles.statusTextError]}>{message}</Text>
    </Animated.View>
  );
}
