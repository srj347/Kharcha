import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { monthPaymentTotals } from '@/db/payment-methods.repo';
import { dueDateSpend } from '@/db/plan.repo';
import { monthCategoryTotals, monthTotals } from '@/db/transactions.repo';
import { useDbQuery } from '@/db/use-db-query.hook';
import { Feature, isFeatureOn } from '@/features/flags/feature-flags';
import { PaymentIcon } from '@/features/payments/payment-card.component';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { useNow } from '@/shared/hooks/use-now.hook';
import { colors, tintColors } from '@/shared/styles/tokens';
import { formatMonthLabel, formatShortMonth, monthKey, monthKeysEndingAt, shiftMonthKey } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

import { toCategoryBars, toMonthBars } from './insights-math';
import { styles } from './insights.styles';

const TREND_MONTHS = 6;

// [start, end) of a calendar month in local time, as epoch ms.
function monthRange(key: string): [number, number] {
  const [year, month] = key.split('-').map(Number);
  return [new Date(year, month - 1, 1).getTime(), new Date(year, month, 1).getTime()];
}

function loadMonth(key: string) {
  const months = monthTotals(monthKeysEndingAt(key, TREND_MONTHS));
  const payments = monthPaymentTotals(key);
  return {
    categories: toCategoryBars(monthCategoryTotals(key)),
    // Shown once at least one expense this month has a payment method.
    payments: payments.some((row) => row.paymentMethodId !== null) ? toCategoryBars(payments) : [],
    trend: toMonthBars(months),
    total: months[months.length - 1]?.totalPaise ?? 0,
    planned: isFeatureOn(Feature.Plan) ? dueDateSpend(...monthRange(key)) : 0,
    previous: months[months.length - 2]?.totalPaise ?? 0,
  };
}

// The Spent half of Insights: one calendar month by category, by payment
// method, and the last six months.
export function SpentView() {
  const currentMonth = monthKey(useNow());
  const [selected, setSelected] = useState<string | null>(null);
  const month = selected ?? currentMonth;
  const data = useDbQuery(() => loadMonth(month), `insights-${month}`);
  const isCurrent = month === currentMonth;
  const previousLabel = formatMonthLabel(shiftMonthKey(month, -1)).split(' ')[0];

  function go(delta: number) {
    void Haptics.selectionAsync();
    const next = shiftMonthKey(month, delta);
    setSelected(next > currentMonth ? currentMonth : next);
  }

  return (
    <View style={styles.view}>
      <View style={styles.monthRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => go(-1)} style={styles.monthButton}>
          <SymbolView name="chevron.left" size={16} weight="semibold" tintColor={colors.text} />
        </Pressable>
        <Text style={styles.monthLabel} accessibilityRole="header">
          {formatMonthLabel(month)}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          accessibilityState={{ disabled: isCurrent }}
          disabled={isCurrent}
          onPress={() => go(1)}
          style={[styles.monthButton, isCurrent && styles.monthButtonDisabled]}>
          <SymbolView name="chevron.right" size={16} weight="semibold" tintColor={colors.text} />
        </Pressable>
      </View>

      <View style={styles.totalBlock}>
        <Text style={styles.total} adjustsFontSizeToFit numberOfLines={1}>
          {formatINR(data.total)}
        </Text>
        <Text style={styles.totalCaption}>
          {isCurrent ? 'so far · ' : ''}
          {previousLabel} was {formatINR(data.previous)}
        </Text>
        {data.planned > 0 ? (
          <View style={styles.plannedChip}>
            <SymbolView name="repeat" size={11} weight="semibold" tintColor={colors.textMuted} />
            <Text style={styles.plannedText}>
              {formatINR(data.planned)} of it is EMIs and bills · {formatINR(Math.max(0, data.total - data.planned))} day-to-day
            </Text>
          </View>
        ) : null}
      </View>

      <Text style={styles.sectionTitle} accessibilityRole="header">
        BY CATEGORY
      </Text>
      <View style={styles.card}>
        {data.categories.length === 0 ? (
          <Text style={styles.emptyText}>No expenses in {formatMonthLabel(month)}.</Text>
        ) : (
          data.categories.map((bar) => (
            <View
              key={bar.categoryId}
              style={styles.categoryRow}
              accessible
              accessibilityLabel={`${bar.name}, ${formatINR(bar.totalPaise)}, ${bar.percent} percent`}>
              <CategoryIcon icon={bar.icon} tint={bar.tint} size="small" />
              <View style={styles.categoryBody}>
                <View style={styles.categoryLine}>
                  <Text style={styles.categoryName}>{bar.name}</Text>
                  <Text style={styles.categoryAmount}>
                    <Text style={styles.categoryPercent}>{bar.percent}%  </Text>
                    {formatINR(bar.totalPaise)}
                  </Text>
                </View>
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${Math.max(bar.fraction * 100, 2)}%` }]} />
                </View>
              </View>
            </View>
          ))
        )}
      </View>

      {data.payments.length > 0 ? (
        <>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            BY PAYMENT METHOD
          </Text>
          <View style={styles.card}>
            {data.payments.map((bar) => (
              <View
                key={bar.paymentMethodId ?? 'none'}
                style={styles.categoryRow}
                accessible
                accessibilityLabel={`${bar.label}, ${formatINR(bar.totalPaise)}, ${bar.percent} percent`}>
                {bar.kind === null ? (
                  <View style={styles.noMethodIcon}>
                    <SymbolView name="questionmark" size={13} weight="semibold" tintColor={colors.textMuted} />
                  </View>
                ) : (
                  <PaymentIcon kind={bar.kind} tint={bar.tint} />
                )}
                <View style={styles.categoryBody}>
                  <View style={styles.categoryLine}>
                    <Text style={[styles.categoryName, bar.kind === null && styles.notSet]}>{bar.label}</Text>
                    <Text style={styles.categoryAmount}>
                      <Text style={styles.categoryPercent}>{bar.percent}%  </Text>
                      {formatINR(bar.totalPaise)}
                    </Text>
                  </View>
                  <View style={styles.track}>
                    <View
                      style={[
                        styles.fill,
                        { width: `${Math.max(bar.fraction * 100, 2)}%` },
                        { backgroundColor: bar.kind === null ? colors.border : tintColors[bar.tint].foreground },
                      ]}
                    />
                  </View>
                </View>
              </View>
            ))}
          </View>
        </>
      ) : null}

      <Text style={styles.sectionTitle} accessibilityRole="header">
        LAST 6 MONTHS
      </Text>
      <View style={[styles.card, styles.trendCard]}>
        {data.trend.map((bar) => {
          const active = bar.monthKey === month;
          return (
            <Pressable
              key={bar.monthKey}
              accessibilityRole="button"
              accessibilityLabel={`${formatMonthLabel(bar.monthKey)}, ${formatINR(bar.totalPaise)}`}
              accessibilityState={{ selected: active }}
              onPress={() => setSelected(bar.monthKey)}
              style={styles.trendColumn}>
              <View style={styles.trendBarArea}>
                <View style={[styles.trendBar, active && styles.trendBarActive, { height: `${Math.max(bar.fraction * 100, 3)}%` }]} />
              </View>
              <Text style={[styles.trendLabel, active && styles.trendLabelActive]}>{formatShortMonth(bar.monthKey)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
