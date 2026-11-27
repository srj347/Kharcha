import * as Haptics from 'expo-haptics';
import { Stack } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { ActionSheetIOS, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { getDefaultPaymentMethodId, listPaymentMethods, setDefaultPaymentMethodId } from '@/db/payment-methods.repo';
import { PaymentKind, type PaymentMethod } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { HeaderButton } from '@/shared/components/header-button.component';
import { ListRow } from '@/shared/components/list-row.component';
import { useNow } from '@/shared/hooks/use-now.hook';
import { cardColors, colors, tintColors } from '@/shared/styles/tokens';
import { formatShortDate } from '@/shared/utils/date';

import { NetworkMark } from './payment-card.component';
import { billingDates, daysUntil, DUE_SOON_DAYS, DUE_URGENT_DAYS, isBillPaid, relativeDays } from './payment-billing';
import { isCard, KIND_LABELS, KIND_SYMBOLS, maskedNumber, shortLabel } from './payment-format';
import { groupByBank, matchesSearch } from './payment-groups';
import { chooseKindToAdd, openPaymentEditor, openPaymentMethod } from './payment-navigation';
import { styles } from './payment-methods.styles';

const STAGGER_MS = 50;
const ADD_TILES = [PaymentKind.CreditCard, PaymentKind.DebitCard, PaymentKind.BankAccount, PaymentKind.Upi];

function AddButton() {
  return <HeaderButton label="Add" accessibilityLabel="Add a payment method" onPress={chooseKindToAdd} />;
}

function load() {
  return { methods: listPaymentMethods(), defaultId: getDefaultPaymentMethodId() };
}

// "Default for new expenses": every new expense gets it unless the sentence
// or the bank SMS names another method.
export function pickDefaultPaymentMethod(methods: PaymentMethod[]) {
  const options = [...methods.map(shortLabel), 'No default', 'Cancel'];
  ActionSheetIOS.showActionSheetWithOptions(
    {
      title: 'Default for new expenses',
      message: 'Used when what you say or the bank SMS does not name a payment method.',
      options,
      cancelButtonIndex: options.length - 1,
    },
    (index) => {
      if (index === options.length - 1) return;
      setDefaultPaymentMethodId(methods[index]?.id ?? null);
      void Haptics.selectionAsync();
    },
  );
}

interface DueBill {
  method: PaymentMethod;
  due: number;
  days: number;
  paid: boolean;
}

function dueBill(method: PaymentMethod, now: number): DueBill | null {
  if (method.kind !== PaymentKind.CreditCard) return null;
  const { nextDue } = billingDates(method.statementDay, method.dueDay, now);
  if (nextDue === null) return null;
  return { method, due: nextDue, days: daysUntil(nextDue, now), paid: isBillPaid(method.billPaidFor, nextDue) };
}

function subtitle(method: PaymentMethod): string {
  if (method.kind === PaymentKind.Upi) return method.upiId ?? 'UPI';
  if (method.kind === PaymentKind.Cash) return '';
  const kind = method.kind === PaymentKind.CreditCard ? 'Credit' : method.kind === PaymentKind.DebitCard ? 'Debit' : KIND_LABELS[method.kind];
  const number = maskedNumber(method.last4);
  return number ? `${kind} · ${number}` : kind;
}

// A small picture of the card in its colour, for rows.
function MiniCard({ method }: { method: PaymentMethod }) {
  return (
    <View style={[styles.miniCard, { backgroundColor: cardColors[method.tint] }]}>
      {isCard(method.kind) ? (
        <View style={styles.miniNetwork}>
          <NetworkMark network={method.network} small />
        </View>
      ) : (
        <SymbolView name={KIND_SYMBOLS[method.kind] as SFSymbol} size={14} tintColor="rgba(255,255,255,0.9)" />
      )}
    </View>
  );
}

function DueChip({ bill, now }: { bill: DueBill; now: number }) {
  if (bill.paid) {
    return (
      <View style={[styles.chip, { backgroundColor: tintColors.green.background }]}>
        <Text style={[styles.chipText, { color: tintColors.green.foreground }]}>Paid</Text>
      </View>
    );
  }
  const urgent = bill.days <= DUE_URGENT_DAYS;
  return (
    <View style={[styles.chip, { backgroundColor: urgent ? tintColors.orange.background : colors.surfaceMuted }]}>
      <Text style={[styles.chipText, { color: urgent ? tintColors.orange.foreground : colors.textMuted }]}>Due {formatShortDate(bill.due, now)}</Text>
    </View>
  );
}

function MethodRow({ method, isDefault, first, bill, now }: { method: PaymentMethod; isDefault: boolean; first: boolean; bill: DueBill | null; now: number }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${[method.label, subtitle(method)].filter(Boolean).join(', ')}${isDefault ? ', default' : ''}${bill ? (bill.paid ? ', bill paid' : `, due ${formatShortDate(bill.due, now)}`) : ''}`}
      onPress={() => openPaymentMethod(method.id)}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
      {!first ? <View style={styles.rowDivider} /> : null}
      <MiniCard method={method} />
      <View style={styles.rowText}>
        <Text style={styles.rowLabel} numberOfLines={1}>
          {method.label}
          {isDefault ? <Text style={styles.rowDefault}> · Default</Text> : null}
        </Text>
        {subtitle(method) ? (
          <Text style={styles.rowSubtitle} numberOfLines={1}>
            {subtitle(method)}
          </Text>
        ) : null}
      </View>
      {bill ? <DueChip bill={bill} now={now} /> : null}
      <SymbolView name="chevron.right" size={13} weight="semibold" tintColor={colors.textMuted} />
    </Pressable>
  );
}

export function PaymentMethodsScreen() {
  const { methods, defaultId } = useDbQuery(load, 'payment-methods');
  const now = useNow();
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const defaultMethod = methods.find((method) => method.id === defaultId) ?? null;
  const onlyCash = methods.every((method) => method.kind === PaymentKind.Cash);
  const searching = query.trim().length > 0;

  const bills = new Map<string, DueBill>();
  for (const method of methods) {
    const bill = dueBill(method, now);
    if (bill) bills.set(method.id, bill);
  }
  const dueSoon = [...bills.values()].filter((bill) => !bill.paid && bill.days <= DUE_SOON_DAYS).sort((a, b) => a.due - b.due);
  const groups = groupByBank(methods.filter((method) => matchesSearch(method, query)));

  function toggleGroup(key: string) {
    const next = new Set(collapsed);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setCollapsed(next);
    void Haptics.selectionAsync();
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardDismissMode="on-drag" contentContainerStyle={styles.content}>
      <Stack.Screen
        options={{
          headerRight: AddButton,
          headerSearchBarOptions: onlyCash
            ? undefined
            : {
                placeholder: 'Bank, card name or last 4 digits',
                autoCapitalize: 'none',
                onChangeText: (event) => setQuery(event.nativeEvent.text),
                onCancelButtonPress: () => setQuery(''),
              },
        }}
      />

      {onlyCash ? (
        <Animated.View entering={FadeInDown.duration(380)} style={styles.empty}>
          <Text style={styles.emptyTitle}>Your cards, one tap away</Text>
          <Text style={styles.emptyText}>
            Save your cards, bank accounts and UPI IDs once. When someone asks for them, share them on WhatsApp in two taps.
          </Text>
          <View style={styles.tiles}>
            {ADD_TILES.map((kind) => (
              <Pressable
                key={kind}
                accessibilityRole="button"
                accessibilityLabel={`Add ${KIND_LABELS[kind]}`}
                onPress={() => openPaymentEditor({ kind })}
                style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}>
                <SymbolView name={KIND_SYMBOLS[kind] as SFSymbol} size={22} tintColor={colors.accent} />
                <Text style={styles.tileText}>{kind === PaymentKind.Upi ? 'UPI ID' : KIND_LABELS[kind]}</Text>
              </Pressable>
            ))}
          </View>
        </Animated.View>
      ) : null}

      {!searching && dueSoon.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>BILLS DUE SOON</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dueStrip} style={styles.dueScroll}>
            {dueSoon.map((bill, index) => {
              const urgent = bill.days <= DUE_URGENT_DAYS;
              const palette = tintColors.orange;
              return (
                <Animated.View key={bill.method.id} entering={FadeInDown.delay(index * STAGGER_MS)}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${bill.method.label}, due ${formatShortDate(bill.due, now)}, ${relativeDays(bill.days)}`}
                    onPress={() => openPaymentMethod(bill.method.id)}
                    style={({ pressed }) => [styles.dueTile, urgent && { backgroundColor: palette.background }, pressed && styles.tilePressed]}>
                    <Text style={[styles.dueLabel, urgent && { color: palette.foreground }]} numberOfLines={1}>
                      {bill.method.label}
                    </Text>
                    <Text style={[styles.dueDate, urgent && { color: palette.foreground }]}>
                      Due {formatShortDate(bill.due, now)} · {relativeDays(bill.days)}
                    </Text>
                  </Pressable>
                </Animated.View>
              );
            })}
          </ScrollView>
        </>
      ) : null}

      {onlyCash
        ? null
        : groups.map((group, index) => {
            const open = searching || !collapsed.has(group.key);
            return (
              <Animated.View key={group.key} entering={FadeInDown.delay(index * STAGGER_MS)}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open }}
                  accessibilityLabel={`${group.title}, ${group.methods.length}`}
                  onPress={() => toggleGroup(group.key)}
                  disabled={searching}
                  style={styles.groupHeader}>
                  <Text style={styles.groupTitle}>
                    {group.title.toUpperCase()} · {group.methods.length}
                  </Text>
                  {searching ? null : <SymbolView name={open ? 'chevron.down' : 'chevron.right'} size={12} weight="semibold" tintColor={colors.textMuted} />}
                </Pressable>
                {open ? (
                  <Animated.View entering={FadeIn.duration(180)} style={styles.group}>
                    {group.methods.map((method, row) => (
                      <MethodRow key={method.id} method={method} isDefault={method.id === defaultId} first={row === 0} bill={bills.get(method.id) ?? null} now={now} />
                    ))}
                  </Animated.View>
                ) : null}
              </Animated.View>
            );
          })}

      {searching && groups.length === 0 ? <Text style={styles.noResults}>No payment method matches “{query.trim()}”.</Text> : null}

      {searching ? null : (
        <>
          <Text style={styles.sectionTitle}>NEW EXPENSES</Text>
          <ListRow
            first
            last
            symbol="checkmark.circle"
            label="Default"
            value={defaultMethod ? defaultMethod.label : 'None'}
            onPress={() => pickDefaultPaymentMethod(methods)}
          />
          <Text style={styles.footnote}>
            Say how you paid, like “500 on Swiggy with HDFC card”, or let a bank SMS show the card. Otherwise every new expense gets the default.
          </Text>

          <View style={styles.lockNote}>
            <SymbolView name="lock.fill" size={13} tintColor={colors.textMuted} />
            <Text style={styles.lockText}>
              Full numbers, CVVs and PINs stay in the iOS Keychain on this iPhone. Kharcha asks for Face ID before it shows, copies or shares them.
            </Text>
          </View>
        </>
      )}
    </ScrollView>
  );
}
