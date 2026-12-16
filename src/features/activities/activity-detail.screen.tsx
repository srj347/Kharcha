import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';

import { getActivitySummary, getOngoingActivity, setOngoingActivity } from '@/db/activities.repo';
import { activityCategoryTotals, listTransactions } from '@/db/transactions.repo';
import { useDbQuery } from '@/db/use-db-query.hook';
import { itemCountLabel } from '@/features/bills/bill-format';
import { toCategoryBars } from '@/features/insights/insights-math';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { HeaderButton } from '@/shared/components/header-button.component';
import { TransactionRowItem } from '@/shared/components/transaction-row.component';
import { useNow } from '@/shared/hooks/use-now.hook';
import { colors } from '@/shared/styles/tokens';
import { dayKey, formatDayLabel } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

import { styles } from './activity-detail.styles';
import { budgetStatus, describeSummary } from './activity-math';
import { openActivityEditor } from './activity-navigation';

// An activity is small (a trip has tens of expenses), so the list loads at once.
const MAX_ROWS = 1000;

function openEntry(id: string) {
  router.push({ pathname: '/entry', params: { id } });
}

function loadActivity(id: string, categoryId: string | null) {
  return {
    summary: getActivitySummary(id),
    categories: toCategoryBars(activityCategoryTotals(id)),
    rows: listTransactions({ activityId: id, categoryId: categoryId ?? undefined, limit: MAX_ROWS }),
    ongoing: getOngoingActivity()?.activity.id === id,
  };
}

export function ActivityDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id?: string }>();
  const now = useNow();
  const [filter, setFilter] = useState<string | null>(null);
  const data = useDbQuery(() => loadActivity(id, filter), `activity-${id}-${filter ?? 'all'}`);
  const { summary } = data;

  if (!summary) {
    return (
      <View style={styles.missing}>
        <Stack.Screen options={{ title: 'Activity', headerRight: () => null }} />
        <Text style={styles.missingText}>This activity was deleted. Its expenses are still in History.</Text>
      </View>
    );
  }

  const activityId = summary.id;
  const budget = budgetStatus(summary.totalPaise, summary.budgetPaise);
  const filterName = data.categories.find((bar) => bar.categoryId === filter)?.name;

  function EditButton() {
    return <HeaderButton label="Edit" onPress={() => openActivityEditor({ id: activityId })} />;
  }

  function toggleOngoing(on: boolean) {
    void Haptics.selectionAsync();
    setOngoingActivity(on ? activityId : null);
  }

  function toggleFilter(categoryId: string) {
    void Haptics.selectionAsync();
    setFilter((current) => (current === categoryId ? null : categoryId));
  }

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.scroll} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: summary.name, headerRight: EditButton }} />

      <View style={styles.hero}>
        <CategoryIcon icon={summary.icon} tint={summary.tint} />
        <Text style={styles.total} adjustsFontSizeToFit numberOfLines={1}>
          {formatINR(summary.totalPaise)}
        </Text>
        <Text style={styles.meta}>
          {summary.done ? 'Done · ' : ''}
          {describeSummary(summary, now)}
        </Text>
      </View>

      {budget ? (
        <View style={styles.card} accessible accessibilityLabel={`Budget: ${budget.label}`}>
          <View style={styles.track}>
            <View style={[styles.fill, budget.over && styles.fillOver, { width: `${Math.max(budget.fraction * 100, 2)}%` }]} />
          </View>
          <Text style={[styles.budgetLabel, budget.over && styles.budgetOver]}>{budget.label}</Text>
        </View>
      ) : null}

      {!summary.done ? (
        <View style={[styles.card, styles.switchRow]}>
          <View style={styles.switchText}>
            <Text style={styles.switchLabel}>Add new expenses here</Text>
            <Text style={styles.switchHint}>Every expense you add joins {summary.name} until you turn this off.</Text>
          </View>
          <Switch style={{ alignSelf: 'center' }} value={data.ongoing} onValueChange={toggleOngoing} trackColor={{ true: colors.accent }} accessibilityLabel="Add new expenses here" />
        </View>
      ) : null}

      {data.categories.length > 0 ? (
        <>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            BY CATEGORY
          </Text>
          <View style={styles.card}>
            {data.categories.map((bar) => {
              const selected = bar.categoryId === filter;
              return (
                <Pressable
                  key={bar.categoryId}
                  accessibilityRole="button"
                  accessibilityLabel={`${bar.name}, ${formatINR(bar.totalPaise)}, ${bar.percent} percent`}
                  accessibilityHint={selected ? 'Shows all expenses again' : `Shows only ${bar.name} expenses`}
                  accessibilityState={{ selected }}
                  onPress={() => toggleFilter(bar.categoryId)}
                  style={[styles.categoryRow, selected && styles.categoryRowSelected]}>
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
                </Pressable>
              );
            })}
          </View>
        </>
      ) : null}

      <View style={styles.listHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {filterName ? `${filterName.toUpperCase()} EXPENSES` : 'EXPENSES'}
        </Text>
        {filter ? (
          <Pressable accessibilityRole="button" onPress={() => setFilter(null)} hitSlop={10}>
            <Text style={styles.showAll}>Show all</Text>
          </Pressable>
        ) : null}
      </View>
      {data.rows.length === 0 ? (
        <Text style={styles.emptyText}>
          No expenses yet. Pick {summary.name} when you add an expense, or say its name, like “{summary.name.toLowerCase()} lunch 500”.
        </Text>
      ) : (
        <View style={styles.list}>
          {data.rows.map((row, index) => (
            <View key={row.id}>
              {index > 0 ? <View style={styles.divider} /> : null}
              <TransactionRowItem row={row} meta={[row.categoryName, itemCountLabel(row.billItemCount), formatDayLabel(dayKey(row.occurredAt), now)].filter(Boolean).join(' · ')} onPress={openEntry} />
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}
