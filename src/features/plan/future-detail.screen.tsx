import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import { getActivity } from '@/db/activities.repo';
import { futureSpend, getFutureExpense, listIncomes, setFutureDone } from '@/db/plan.repo';
import { addTransaction, deleteTransaction } from '@/db/transactions.repo';
import { TransactionSource } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { openActivity } from '@/features/activities/activity-navigation';
import { HeaderButton } from '@/shared/components/header-button.component';
import { useNow } from '@/shared/hooks/use-now.hook';
import { colors } from '@/shared/styles/tokens';
import { showToast } from '@/shared/toast/toast.store';
import { dayKey } from '@/shared/utils/date';
import { formatINR, paiseToInputText, parseAmountInput } from '@/shared/utils/money';

import { styles } from './future-detail.styles';
import { relativeDay, shortDay } from './plan-format';
import { periodContaining, reserveFor, reserveMonthsLeft, reservedThrough, salaryDayOf } from './plan-math';
import { openFutureEditor } from './plan-navigation';
import { syncPlanReminders } from './plan-reminders';
import { ProgressRing } from './progress-ring.component';

function load(id: string, todayKey: string) {
  const future = getFutureExpense(id);
  if (!future) return null;
  const salaryDay = salaryDayOf(listIncomes());
  const period = periodContaining(todayKey, salaryDay);
  return {
    future,
    savedPaise: reservedThrough(future, period, salaryDay),
    partPaise: reserveFor(future, period, salaryDay),
    monthsLeft: reserveMonthsLeft(future, period, salaryDay),
    spentPaise: futureSpend(future, 0, Number.MAX_SAFE_INTEGER),
    activity: future.activityId ? getActivity(future.activityId) : null,
  };
}

export function FutureDetailScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const now = useNow();
  const todayKey = dayKey(now);
  const data = useDbQuery(() => load(id, todayKey), `future-${id}-${todayKey}`);

  if (!data) {
    return (
      <View style={styles.missing}>
        <Stack.Screen options={{ title: '' }} />
        <Text style={styles.missingText}>This was deleted.</Text>
      </View>
    );
  }

  const { future, savedPaise, partPaise, monthsLeft, spentPaise, activity } = data;
  const done = future.doneOn !== null;
  const passed = future.dueOn < todayKey;
  const fraction = savedPaise / future.amountPaise;
  const leftToSave = Math.max(0, future.amountPaise - savedPaise);

  // One prompt, amount filled in with what is still unpaid.
  function logPayment() {
    const suggested = Math.max(100, future.amountPaise - spentPaise);
    Alert.prompt(
      `Pay for ${future.name}`,
      'It is logged as an expense and counts against the money set aside, not as extra spending.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log',
          isPreferred: true,
          onPress: (text?: string) => {
            const amountPaise = parseAmountInput((text ?? '').replace(/[,\s₹]/g, ''));
            if (amountPaise === null) {
              Alert.alert('Enter an amount', 'Enter the amount you paid, up to ₹99,99,999.');
              return;
            }
            const saved = addTransaction({
              amountPaise,
              categoryId: future.categoryId,
              activityId: future.activityId,
              futureExpenseId: future.id,
              note: future.name,
              source: TransactionSource.Manual,
            });
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            showToast({ message: `Logged ${formatINR(amountPaise)} for ${future.name}`, actionLabel: 'Undo', onAction: () => deleteTransaction(saved.id) });
          },
        },
      ],
      'plain-text',
      paiseToInputText(suggested),
      'decimal-pad',
    );
  }

  function toggleDone() {
    setFutureDone(future.id, done ? null : todayKey);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    void syncPlanReminders();
  }

  let status = `${formatINR(partPaise)} this month · ${monthsLeft} ${monthsLeft === 1 ? 'month' : 'months'} to go`;
  if (leftToSave === 0) status = 'All of it is set aside';
  if (passed && !done) status = 'The date has passed';
  if (done) status = `Done${future.doneOn ? ` on ${shortDay(future.doneOn, todayKey)}` : ''}`;

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.scroll} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: future.name, headerRight: () => <HeaderButton label="Edit" onPress={() => openFutureEditor({ id })} /> }} />

      <Animated.View entering={FadeInDown.springify().damping(18)} style={styles.hero}>
        <ProgressRing fraction={fraction} icon={future.icon} tint={future.tint} size={112} />
        <Text style={styles.saved}>{formatINR(savedPaise)}</Text>
        <Text style={styles.of}>set aside of {formatINR(future.amountPaise)}</Text>
        <View style={styles.chip}>
          <SymbolView name="calendar" size={12} tintColor={colors.textMuted} />
          <Text style={styles.chipText}>
            {shortDay(future.dueOn, todayKey)} · {relativeDay(future.dueOn, todayKey).toLowerCase()}
          </Text>
        </View>
        <Text style={[styles.status, passed && !done && styles.statusWarn]}>{status}</Text>
      </Animated.View>

      <Animated.View entering={FadeIn.delay(100)} style={styles.stats}>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{formatINR(leftToSave)}</Text>
          <Text style={styles.statLabel}>Still to set aside</Text>
        </View>
        <View style={styles.stat}>
          <Text style={styles.statValue}>{formatINR(spentPaise)}</Text>
          <Text style={styles.statLabel}>Spent on it</Text>
        </View>
      </Animated.View>

      {!done ? (
        <Pressable accessibilityRole="button" onPress={logPayment} style={({ pressed }) => [styles.primary, pressed && styles.primaryPressed]}>
          <SymbolView name="plus.circle.fill" size={18} tintColor={colors.onAccent} />
          <Text style={styles.primaryText}>Log a payment for it</Text>
        </Pressable>
      ) : null}

      {activity ? (
        <Pressable accessibilityRole="button" onPress={() => openActivity(activity.id)} style={({ pressed }) => [styles.linkRow, pressed && styles.pressed]}>
          <SymbolView name="flag" size={16} tintColor={colors.accent} />
          <Text style={styles.linkText}>Expenses in {activity.name} count here</Text>
          <SymbolView name="chevron.right" size={13} weight="semibold" tintColor={colors.textMuted} />
        </Pressable>
      ) : null}

      <Pressable accessibilityRole="button" onPress={toggleDone} style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}>
        <Text style={styles.secondaryText}>{done ? 'Open again' : passed ? 'Finish: stop setting money aside' : 'Mark as done'}</Text>
      </Pressable>
      <Text style={styles.footnote}>
        Kharcha sets aside an equal part every plan month until the date. Payments you log for it, or expenses in its activity, use that money instead of
        your free-to-spend.
      </Text>
    </ScrollView>
  );
}
