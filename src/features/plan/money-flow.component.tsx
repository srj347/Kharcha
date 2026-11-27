import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { Pressable, Text, View, type ColorValue } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { useCountUp } from '@/shared/hooks/use-count-up.hook';
import { colors, tintColors } from '@/shared/styles/tokens';
import { formatINR } from '@/shared/utils/money';

import { flowRows, FlowStep, type FlowRow } from './money-flow';
import { styles } from './money-flow.styles';
import type { PlanOverview } from './plan.service';
import { periodLabel } from './plan-format';
import { DueState } from './plan-math';

export const FLOW_COLORS = {
  income: colors.text,
  recurring: tintColors.blue.foreground,
  reserve: tintColors.purple.foreground,
  spent: tintColors.amber.foreground,
  free: colors.accent,
  over: colors.danger,
} as const;

const POUR_MS = 520;
const STAGGER_MS = 110;

// One bar of the flow. Income and Free grow from the left; a deduction
// pours out from the right end of the money left, so the eye follows the
// money down the card.
function FlowBar({ row, index, color, fromRight }: { row: FlowRow; index: number; color: ColorValue; fromRight: boolean }) {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(reduceMotion ? 1 : 0);

  // Pours once when the bar appears; later changes move it at once.
  useEffect(() => {
    progress.set(reduceMotion ? 1 : withDelay(140 + index * STAGGER_MS, withTiming(1, { duration: POUR_MS, easing: Easing.out(Easing.cubic) })));
  }, [index, progress, reduceMotion]);

  const animatedStyle = useAnimatedStyle(() => {
    const width = row.width * progress.get();
    const left = fromRight ? row.start + row.width - width : row.start;
    return { left: `${left * 100}%`, width: `${Math.max(width * 100, progress.get() > 0 ? 1.2 : 0)}%` };
  });

  return (
    <View style={styles.track}>
      <Animated.View style={[styles.bar, { backgroundColor: color }, animatedStyle]} />
    </View>
  );
}

interface StepText {
  label: string;
  detail?: string;
  color: ColorValue;
  sign: '' | '−' | '+';
  onPress?: () => void;
  chevron?: boolean;
}

export interface MoneyFlowProps {
  overview: PlanOverview;
  onIncome: () => void;
  onRecurring: () => void;
  onReserve: () => void;
  onSpent: () => void;
}

export function MoneyFlow({ overview, onIncome, onRecurring, onReserve, onSpent }: MoneyFlowProps) {
  const { totals, freePaise, perDayPaise, daysLeft, period, todayKey, salaryDay } = overview;
  const rounded = Math.round(freePaise / 100) * 100;
  const shown = useCountUp(rounded);
  const over = freePaise < 0;
  const noIncome = totals.incomePaise === 0;
  const rows = flowRows(totals);

  const paid = overview.due.filter((item) => item.state === DueState.Paid || item.state === DueState.Assumed).length;
  const counted = overview.due.filter((item) => item.state !== DueState.Skipped).length;
  const goals = overview.reserves.filter((reserve) => reserve.partPaise > 0).map((reserve) => reserve.future.name);
  const incomeName = overview.incomes.length === 1 ? overview.incomes[0].name : 'Income';

  const days = `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`;
  const pace = salaryDay ? `${days} to payday` : `${days} left`;
  let caption = `≈ ${formatINR(perDayPaise)} a day · ${pace}`;
  if (over) caption = `More than your income · ${pace}`;
  if (noIncome) caption = 'Add your income to see what is really free';

  const text: Record<FlowStep, StepText> = {
    [FlowStep.Income]: { label: incomeName, color: FLOW_COLORS.income, sign: '', detail: noIncome ? 'Add' : undefined, onPress: onIncome, chevron: noIncome },
    [FlowStep.Recurring]: { label: 'EMIs and bills', detail: counted > 0 ? `${paid} of ${counted} paid` : undefined, color: FLOW_COLORS.recurring, sign: '−', onPress: onRecurring },
    [FlowStep.Reserve]: { label: 'Set aside', detail: goals.join(', '), color: FLOW_COLORS.reserve, sign: '−', onPress: onReserve },
    [FlowStep.Spent]: {
      label: 'Day-to-day',
      detail: totals.cardGapPaise > 0 ? `with ${formatINR(totals.cardGapPaise)} card bill` : 'By category',
      color: FLOW_COLORS.spent,
      sign: '−',
      onPress: onSpent,
      chevron: true,
    },
    [FlowStep.Free]: { label: over ? 'Over' : 'Free', color: over ? FLOW_COLORS.over : FLOW_COLORS.free, sign: '' },
  };

  return (
    <Animated.View entering={FadeInDown.springify().damping(18)} style={[styles.card, over && styles.cardOver]}>
      <View style={styles.top}>
        <Text style={styles.kicker}>{over ? 'OVER PLAN' : 'FREE TO SPEND'}</Text>
        <View style={styles.periodChip}>
          <SymbolView name="calendar" size={12} tintColor={colors.textMuted} />
          <Text style={styles.periodText}>{periodLabel(period.start, period.end, todayKey)}</Text>
        </View>
      </View>

      <Text
        style={[styles.amount, over && styles.amountOver]}
        adjustsFontSizeToFit
        numberOfLines={1}
        accessibilityLabel={`${over ? 'Over plan by' : 'Free to spend'} ${formatINR(Math.abs(rounded))}`}>
        {over ? '−' : ''}
        {formatINR(Math.abs(shown))}
      </Text>
      <Animated.Text key={caption} entering={FadeIn.duration(240)} style={[styles.caption, over && styles.captionOver]}>
        {caption}
      </Animated.Text>

      <View style={styles.flow}>
        {rows.map((row, index) => {
          const step = text[row.step];
          const isFree = row.step === FlowStep.Free;
          const amount = `${step.sign}${formatINR(row.amountPaise)}`;
          return (
            <View key={row.step}>
              {isFree ? <View style={styles.rule} /> : null}
              <Pressable
                accessibilityRole={step.onPress ? 'button' : undefined}
                accessibilityLabel={`${step.label}, ${amount}${step.detail ? `, ${step.detail}` : ''}`}
                disabled={!step.onPress}
                onPress={() => {
                  void Haptics.selectionAsync();
                  step.onPress?.();
                }}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}>
                <View style={styles.line}>
                  <Text style={[styles.label, isFree && styles.labelStrong]} numberOfLines={1}>
                    {step.label}
                  </Text>
                  {step.detail ? (
                    <Text style={styles.detail} numberOfLines={1}>
                      {step.detail}
                    </Text>
                  ) : (
                    <View style={styles.spacer} />
                  )}
                  <Text style={[styles.value, isFree && styles.valueStrong, isFree && { color: step.color }]}>{amount}</Text>
                  {step.chevron ? <SymbolView name="chevron.right" size={11} weight="semibold" tintColor={colors.textMuted} /> : null}
                </View>
                {!noIncome ? <FlowBar row={row} index={index} color={step.color} fromRight={!isFree && row.step !== FlowStep.Income} /> : null}
              </Pressable>
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}
