import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { getPaymentMethod } from '@/db/payment-methods.repo';
import { getRecurring, listOccurrences } from '@/db/plan.repo';
import { RecurringKind } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { pillLabel } from '@/features/payments/payment-format';
import { shareOnWhatsApp, shareText } from '@/features/payments/share-payment';
import { WhatsAppIcon } from '@/features/payments/whatsapp-icon.component';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { HeaderButton } from '@/shared/components/header-button.component';
import { useNow } from '@/shared/hooks/use-now.hook';
import { colors, tintColors } from '@/shared/styles/tokens';
import { addDays, dayKey, fromDayKey } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';
import { showToast } from '@/shared/toast/toast.store';

import { markDuePaid, showDueActions } from './due-actions';
import { styles } from './recurring-detail.styles';
import { buildRecurringShareText, monthYear, rateLabel, relativeDay, repeatLabel, shortDay } from './plan-format';
import { DueState, dueDates, dueItem, indexOccurrences, lastDueDate, nextDueDate, outstandingPrincipal, paymentsDueBy, totalInterest, type DueItem } from './plan-math';
import { openRecurringEditor } from './plan-navigation';
import { useAccountReveal } from './use-account-reveal.hook';

const HISTORY_MONTHS = 13;
const AHEAD_MONTHS = 3;

function load(id: string, todayKey: string) {
  const recurring = getRecurring(id);
  if (!recurring) return null;
  const today = fromDayKey(todayKey);
  const fromKey = dayKey(new Date(today.getFullYear(), today.getMonth() - HISTORY_MONTHS, 1).getTime());
  const toKey = dayKey(new Date(today.getFullYear(), today.getMonth() + AHEAD_MONTHS * Math.max(1, recurring.everyMonths), 1).getTime());
  const occurrences = indexOccurrences(listOccurrences(fromKey, toKey, id));
  const since = recurring.trackedFrom > fromKey ? recurring.trackedFrom : fromKey;
  const items = dueDates(recurring, since, toKey).map((due) => dueItem(recurring, due, occurrences, todayKey));
  const method = recurring.paymentMethodId ? getPaymentMethod(recurring.paymentMethodId) : null;
  return { recurring, items: items.reverse(), account: method ? pillLabel(method) : null };
}

function stateLabel(item: DueItem, todayKey: string): { text: string; tone: 'paid' | 'due' | 'muted' } {
  switch (item.state) {
    case DueState.Paid:
      return { text: item.transactionId ? 'Paid · logged' : 'Paid', tone: 'paid' };
    case DueState.Assumed:
      return { text: 'Debited', tone: 'paid' };
    case DueState.Skipped:
      return { text: 'Skipped', tone: 'muted' };
    case DueState.Due:
      return { text: 'Not marked paid', tone: 'due' };
    case DueState.Upcoming:
      return { text: relativeDay(item.dueOn, todayKey), tone: 'muted' };
  }
}

interface DetailRowProps {
  symbol: SFSymbol;
  label: string;
  value: string;
  onPress?: () => void;
  onLongPress?: () => void;
  first?: boolean;
  locked?: boolean;
}

function DetailRow({ symbol, label, value, onPress, onLongPress, first, locked }: DetailRowProps) {
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={`${label}, ${value}`}
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={!onPress && !onLongPress}
      style={({ pressed }) => [styles.detailRow, pressed && styles.pressed]}>
      {!first ? <View style={styles.divider} /> : null}
      <SymbolView name={symbol} size={17} tintColor={colors.accent} />
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue} numberOfLines={2} selectable={!locked}>
        {value}
      </Text>
      {locked ? <SymbolView name="faceid" size={15} tintColor={colors.textMuted} /> : null}
    </Pressable>
  );
}

async function copy(label: string, value: string) {
  await Clipboard.setStringAsync(value);
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  showToast({ message: `${label} copied` });
}

export function RecurringDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const now = useNow();
  const todayKey = dayKey(now);
  const data = useDbQuery(() => load(id, todayKey), `recurring-${id}-${todayKey}`);
  const { number, unlock } = useAccountReveal(id);

  if (!data) {
    return (
      <View style={styles.missing}>
        <Stack.Screen options={{ title: '' }} />
        <Text style={styles.missingText}>This payment was deleted.</Text>
      </View>
    );
  }

  const { recurring, items, account } = data;
  const isLoan = recurring.kind === RecurringKind.Loan;
  // The next date still to pay; today's counts only while it is unpaid.
  const open = items.filter((item) => item.state === DueState.Upcoming || item.state === DueState.Due).map((item) => item.dueOn);
  const next = open.length > 0 ? open[open.length - 1] : nextDueDate(recurring, dayKey(addDays(fromDayKey(todayKey), 1).getTime()));
  const due = items.find((item) => item.state === DueState.Due);
  const paid = paymentsDueBy(recurring, todayKey);
  const outstanding = isLoan ? outstandingPrincipal(recurring.principalPaise, recurring.rateBp, recurring.amountPaise, paid) : null;
  const interest = isLoan ? totalInterest(recurring.principalPaise, recurring.amountPaise, recurring.paymentsCount) : null;
  const ends = lastDueDate(recurring);
  const fraction = recurring.paymentsCount ? paid / recurring.paymentsCount : null;

  async function revealNumber() {
    const shown = number ?? (await unlock('Show the account number'));
    if (shown) await copy(isLoan ? 'Loan number' : 'Account number', shown);
  }

  async function share(on: 'whatsapp' | 'sheet') {
    let full: string | null = null;
    if (recurring.accountLast4) {
      full = await unlock(`Share ${recurring.name}`);
      if (full === null) return;
    }
    const text = buildRecurringShareText(recurring, full || null, account);
    if (on === 'whatsapp') await shareOnWhatsApp(text);
    else await shareText(text);
  }

  const stats: { label: string; value: string }[] = [];
  if (isLoan && recurring.paymentsCount) stats.push({ label: 'EMIs left', value: String(Math.max(0, recurring.paymentsCount - paid)) });
  if (outstanding !== null) stats.push({ label: 'Left to repay', value: formatINR(Math.round(outstanding / 100) * 100) });
  if (ends) stats.push({ label: 'Last payment', value: monthYear(ends) });
  if (recurring.rateBp !== null) stats.push({ label: 'Interest rate', value: rateLabel(recurring.rateBp) });
  if (interest !== null) stats.push({ label: 'Total interest', value: formatINR(interest) });

  const details: Omit<DetailRowProps, 'first'>[] = [];
  if (recurring.provider) details.push({ symbol: 'building.columns', label: isLoan ? 'Lender' : 'Provider', value: recurring.provider, onLongPress: () => void copy('Name', recurring.provider) });
  if (recurring.accountLast4) {
    details.push({
      symbol: 'number',
      label: isLoan ? 'Loan no.' : 'Account no.',
      value: number || `•••• ${recurring.accountLast4}`,
      locked: !number,
      onPress: () => void revealNumber(),
    });
  }
  if (recurring.principalPaise) details.push({ symbol: 'banknote', label: 'Loan amount', value: formatINR(recurring.principalPaise) });
  if (recurring.supportPhone) {
    details.push({
      symbol: 'phone',
      label: 'Customer care',
      value: recurring.supportPhone,
      onPress: () => void Linking.openURL(`tel:${recurring.supportPhone.replace(/[^\d+]/g, '')}`),
      onLongPress: () => void copy('Number', recurring.supportPhone),
    });
  }
  if (recurring.supportEmail) {
    details.push({ symbol: 'envelope', label: 'Email', value: recurring.supportEmail, onPress: () => void Linking.openURL(`mailto:${recurring.supportEmail}`), onLongPress: () => void copy('Email', recurring.supportEmail) });
  }
  if (recurring.note) details.push({ symbol: 'note.text', label: 'Note', value: recurring.note, onLongPress: () => void copy('Note', recurring.note) });

  const upcoming = items.filter((item) => item.dueOn > todayKey).slice(-2);
  const past = items.filter((item) => item.dueOn <= todayKey && item.dueOn >= dayKey(addDays(fromDayKey(todayKey), -400).getTime()));

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.scroll} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: recurring.name, headerRight: () => <HeaderButton label="Edit" onPress={() => openRecurringEditor({ id })} /> }} />

      <Animated.View entering={FadeInDown.springify().damping(18)} style={styles.hero}>
        <CategoryIcon icon={recurring.icon} tint={recurring.tint} />
        <Text style={styles.heroAmount}>
          {recurring.amountVaries ? '≈ ' : ''}
          {formatINR(recurring.amountPaise)}
        </Text>
        <Text style={styles.heroMeta}>{[repeatLabel(recurring), account].filter(Boolean).join(' · ')}</Text>
        <View style={styles.chips}>
          {next ? (
            <View style={styles.chip}>
              <SymbolView name="calendar" size={12} tintColor={colors.textMuted} />
              <Text style={styles.chipText}>
                Next {shortDay(next, todayKey)} · {relativeDay(next, todayKey).toLowerCase()}
              </Text>
            </View>
          ) : (
            <View style={styles.chip}>
              <Text style={styles.chipText}>All payments done</Text>
            </View>
          )}
          <View style={[styles.chip, recurring.autoLog && styles.chipAccent]}>
            <SymbolView name={recurring.autoLog ? 'bolt.fill' : 'eye.slash'} size={11} tintColor={recurring.autoLog ? tintColors.green.foreground : colors.textMuted} />
            <Text style={[styles.chipText, recurring.autoLog && styles.chipAccentText]}>{recurring.autoLog ? (recurring.amountVaries ? 'One-tap log' : 'Logs itself') : 'Plan only'}</Text>
          </View>
        </View>
        {due ? (
          <Pressable accessibilityRole="button" onPress={() => markDuePaid(due)} style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed]}>
            <Text style={styles.primaryText}>Mark {shortDay(due.dueOn, todayKey)} paid</Text>
          </Pressable>
        ) : null}
      </Animated.View>

      {fraction !== null ? (
        <Animated.View entering={FadeIn.delay(100)} style={styles.card}>
          <View style={styles.progressTop}>
            <Text style={styles.progressTitle}>
              {paid} of {recurring.paymentsCount} paid
            </Text>
            <Text style={styles.progressPercent}>{Math.round(fraction * 100)}%</Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.max(2, fraction * 100)}%` }]} />
          </View>
          <View style={styles.stats}>
            {stats.map((stat) => (
              <View key={stat.label} style={styles.stat}>
                <Text style={styles.statValue}>{stat.value}</Text>
                <Text style={styles.statLabel}>{stat.label}</Text>
              </View>
            ))}
          </View>
          {isLoan && outstanding === null ? <Text style={styles.footnote}>Add the loan amount and interest rate to see what is left to repay.</Text> : null}
        </Animated.View>
      ) : null}

      {details.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>DETAILS</Text>
          <View style={styles.group}>
            {details.map((row, index) => (
              <DetailRow key={row.label} {...row} first={index === 0} />
            ))}
          </View>
          <Text style={styles.footnote}>Tap the number to copy it (Face ID first). Touch and hold a detail to copy it.</Text>
        </>
      ) : (
        <Pressable accessibilityRole="button" onPress={() => openRecurringEditor({ id })} style={({ pressed }) => [styles.addDetails, pressed && styles.pressed]}>
          <SymbolView name="doc.badge.plus" size={18} tintColor={colors.accent} />
          <Text style={styles.addDetailsText}>Add the account number, customer care and more, so they are here when you need them.</Text>
        </Pressable>
      )}

      <View style={styles.shareRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Share on WhatsApp" onPress={() => void share('whatsapp')} style={({ pressed }) => [styles.whatsApp, pressed && styles.primaryPressed]}>
          <WhatsAppIcon size={20} />
          <Text style={styles.whatsAppText}>Share on WhatsApp</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="More ways to share" onPress={() => void share('sheet')} style={({ pressed }) => [styles.shareMore, pressed && styles.pressed]}>
          <SymbolView name="square.and.arrow.up" size={18} tintColor={colors.accent} />
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>PAYMENTS</Text>
      <View style={styles.group}>
        {[...upcoming, ...past].map((item, index) => {
          const state = stateLabel(item, todayKey);
          return (
            <Pressable
              key={item.dueOn}
              accessibilityRole="button"
              accessibilityLabel={`${shortDay(item.dueOn, todayKey)}, ${formatINR(item.amountPaise)}, ${state.text}`}
              accessibilityHint="Opens actions"
              onPress={() => showDueActions(item, { openDetail: false })}
              style={({ pressed }) => [styles.paymentRow, pressed && styles.pressed]}>
              {index > 0 ? <View style={styles.divider} /> : null}
              <View style={[styles.stateDot, state.tone === 'paid' && styles.dotPaid, state.tone === 'due' && styles.dotDue]} />
              <Text style={styles.paymentDate}>{shortDay(item.dueOn, todayKey)}</Text>
              <Text style={[styles.paymentState, state.tone === 'due' && styles.dueText]}>{state.text}</Text>
              <Text style={[styles.paymentAmount, item.state === DueState.Skipped && styles.struck]}>{formatINR(item.amountPaise)}</Text>
            </Pressable>
          );
        })}
      </View>
      {items.length === 0 ? <Text style={styles.footnote}>No payments yet.</Text> : null}
      <Text style={styles.footnote}>Tap a payment to mark it paid, skip it, or undo.</Text>
    </ScrollView>
  );
}
