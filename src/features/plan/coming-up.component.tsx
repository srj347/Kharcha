import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { CategoryTint } from '@/db/types';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { enter, fadeIn, layout } from '@/shared/motion/motion';
import { colors, tintColors } from '@/shared/styles/tokens';
import { fromDayKey } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

import { styles } from './coming-up.styles';
import { markDuePaid, showCardBillActions, showDueActions } from './due-actions';
import { monthShort, relativeDay } from './plan-format';
import { daysBetween, DueState } from './plan-math';
import { openFuture, openIncomeEditor, openRecurring } from './plan-navigation';
import { TimelineKind, type TimelineItem } from './plan.service';

const FIRST_ITEMS = 6;
const SOON_DAYS = 3;

interface RowContent {
  key: string;
  icon: string;
  tint: CategoryTint;
  title: string;
  meta: string;
  amount: string;
  amountStyle?: 'income' | 'muted' | 'struck';
  status: { label: string; tone: 'paid' | 'soon' | 'due' | 'plain' } | null;
  action?: { label: string; run: () => void };
  onPress: () => void;
  onLongPress?: () => void;
}

function content(item: TimelineItem, todayKey: string): RowContent {
  const when = relativeDay(item.date, todayKey);
  const soon = daysBetween(todayKey, item.date) <= SOON_DAYS;
  switch (item.kind) {
    case TimelineKind.Recurring: {
      const { due } = item;
      const { recurring } = due;
      const base = {
        key: `r.${recurring.id}.${due.dueOn}`,
        icon: recurring.icon,
        tint: recurring.tint,
        title: recurring.name,
        amount: `${recurring.amountVaries && due.state !== DueState.Paid ? '≈ ' : ''}${formatINR(due.amountPaise)}`,
        onPress: () => openRecurring(recurring.id),
        onLongPress: () => showDueActions(due),
      };
      if (due.state === DueState.Paid) {
        return { ...base, meta: due.transactionId ? 'Paid · in your expenses' : 'Paid', status: { label: 'Paid', tone: 'paid' } };
      }
      if (due.state === DueState.Assumed) return { ...base, meta: 'Debited · plan only', status: { label: 'Done', tone: 'paid' } };
      if (due.state === DueState.Skipped) return { ...base, meta: 'Skipped this time', amountStyle: 'struck', status: null };
      if (due.state === DueState.Due) {
        return { ...base, meta: when, status: null, action: { label: 'Mark paid', run: () => markDuePaid(due) } };
      }
      const auto = recurring.autoLog && !recurring.amountVaries ? ' · logs itself' : '';
      return { ...base, meta: `${when}${auto}`, status: soon ? { label: when, tone: 'soon' } : null };
    }
    case TimelineKind.Income:
      return {
        key: `i.${item.income.income.id}.${item.date}`,
        icon: 'banknote',
        tint: 'green',
        title: item.income.income.name,
        meta: when,
        amount: `+${formatINR(item.income.income.amountPaise)}`,
        amountStyle: 'income',
        status: null,
        onPress: () => openIncomeEditor({ id: item.income.income.id }),
      };
    case TimelineKind.Future:
      return {
        key: `f.${item.future.id}`,
        icon: item.future.icon,
        tint: item.future.tint,
        title: item.future.name,
        meta: `${when} · ${formatINR(item.savedPaise)} set aside`,
        amount: formatINR(item.future.amountPaise),
        status: null,
        onPress: () => openFuture(item.future.id),
      };
    case TimelineKind.CardBill: {
      const { bill } = item;
      return {
        key: `c.${bill.method.id}.${bill.dueOn}`,
        icon: 'creditcard',
        tint: bill.method.tint,
        title: `${bill.method.label} bill`,
        meta: bill.paid
          ? 'Paid'
          : bill.typedPaise !== null
            ? `${when} · amount you typed`
            : bill.amountPaise > 0
              ? `${when} · counted in your spends`
              : `${when} · tap to enter the amount`,
        amount: bill.amountPaise > 0 ? formatINR(bill.amountPaise) : '—',
        amountStyle: 'muted',
        status: bill.paid ? { label: 'Paid', tone: 'paid' } : null,
        onPress: () => showCardBillActions(bill),
      };
    }
  }
}

function DateBlock({ date, todayKey }: { date: string; todayKey: string }) {
  const isToday = date === todayKey;
  return (
    <View style={[styles.dateBlock, isToday && styles.dateToday]}>
      <Text style={[styles.dateDay, isToday && styles.dateTodayText]}>{fromDayKey(date).getDate()}</Text>
      <Text style={[styles.dateMonth, isToday && styles.dateTodayText]}>{monthShort(date).toUpperCase()}</Text>
    </View>
  );
}

function TimelineRow({ item, todayKey, index }: { item: TimelineItem; todayKey: string; index: number }) {
  const row = content(item, todayKey);
  return (
    // Rows that "Show all" adds come in one after the other.
    <Animated.View entering={enter(Math.max(0, index - FIRST_ITEMS))} layout={layout()}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${row.title}, ${row.amount}, ${row.meta}`}
        accessibilityHint={row.onLongPress ? 'Touch and hold for more actions' : undefined}
        onPress={row.onPress}
        onLongPress={row.onLongPress}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <DateBlock date={item.date} todayKey={todayKey} />
        <CategoryIcon icon={row.icon} tint={row.tint} size="small" />
        <View style={styles.text}>
          <Text style={styles.title} numberOfLines={1}>
            {row.title}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {row.meta}
          </Text>
        </View>
        <View style={styles.right}>
          <Text
            style={[
              styles.amount,
              row.amountStyle === 'income' && styles.amountIncome,
              row.amountStyle === 'muted' && styles.amountMuted,
              row.amountStyle === 'struck' && styles.amountStruck,
            ]}>
            {row.amount}
          </Text>
          {row.action ? (
            <Pressable accessibilityRole="button" accessibilityLabel={`${row.action.label}: ${row.title}`} onPress={row.action.run} hitSlop={8} style={styles.actionPill}>
              <Text style={styles.actionText}>{row.action.label}</Text>
            </Pressable>
          ) : row.status ? (
            <Animated.View entering={fadeIn()} style={[styles.status, row.status.tone === 'paid' && styles.statusPaid, row.status.tone === 'soon' && styles.statusSoon]}>
              {row.status.tone === 'paid' ? <SymbolView name="checkmark" size={10} weight="bold" tintColor={tintColors.green.foreground} /> : null}
              <Text style={[styles.statusText, row.status.tone === 'paid' && styles.statusPaidText, row.status.tone === 'soon' && styles.statusSoonText]}>
                {row.status.label}
              </Text>
            </Animated.View>
          ) : null}
        </View>
      </Pressable>
    </Animated.View>
  );
}

// The next five weeks, by date: payments, income, big costs and card bills.
export function ComingUp({ items, todayKey }: { items: TimelineItem[]; todayKey: string }) {
  const [showAll, setShowAll] = useState(false);
  const visible = showAll ? items : items.slice(0, FIRST_ITEMS);

  if (items.length === 0) {
    return (
      <View style={styles.emptyCard}>
        <SymbolView name="calendar.badge.checkmark" size={22} tintColor={colors.textMuted} />
        <Text style={styles.emptyText}>Nothing due in the next five weeks.</Text>
      </View>
    );
  }

  return (
    <Animated.View layout={layout()} style={styles.card}>
      {visible.map((item, index) => (
        <View key={content(item, todayKey).key}>
          {index > 0 ? <View style={styles.divider} /> : null}
          <TimelineRow item={item} todayKey={todayKey} index={index} />
        </View>
      ))}
      {items.length > FIRST_ITEMS ? (
        <Pressable accessibilityRole="button" onPress={() => setShowAll(!showAll)} style={({ pressed }) => [styles.more, pressed && styles.pressed]}>
          <Text style={styles.moreText}>{showAll ? 'Show less' : `Show all ${items.length}`}</Text>
          <SymbolView name={showAll ? 'chevron.up' : 'chevron.down'} size={12} weight="semibold" tintColor={colors.accent} />
        </Pressable>
      ) : null}
    </Animated.View>
  );
}
