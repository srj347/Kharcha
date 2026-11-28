import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, Text, View, type ColorValue } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';

import { useCountUp } from '@/shared/hooks/use-count-up.hook';
import { enter, fadeIn } from '@/shared/motion/motion';
import { useSpringValue } from '@/shared/motion/use-seen-value.hook';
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

// One bar of the flow. It shows its value at once, and moves from the old
// value to the new one when the numbers change (a new expense, a payment).
function FlowBar({ row, color }: { row: FlowRow; color: ColorValue }) {
  const start = useSpringValue(row.start);
  const width = useSpringValue(row.width);

  const animatedStyle = useAnimatedStyle(() => ({
    left: `${start.get() * 100}%`,
    width: `${Math.max(width.get() * 100, width.get() > 0 ? 1.2 : 0)}%`,
  }));

  return (
    <View style={styles.track}>
      <Animated.View style={[styles.bar, { backgroundColor: color }, animatedStyle]} />
    </View>
  );
}

// The big number. It is its own component, so only this text renders again
// while the number rolls.
function FreeAmount({ rounded, over }: { rounded: number; over: boolean }) {
  const shown = useCountUp(rounded);
  return (
    <Text
      style={[styles.amount, over && styles.amountOver]}
      adjustsFontSizeToFit
      numberOfLines={1}
      accessibilityLabel={`${over ? 'Over plan by' : 'Free to spend'} ${formatINR(Math.abs(rounded))}`}>
      {/* The sign follows the rolling value, so it flips when the number crosses zero. */}
      {shown < 0 ? '−' : ''}
      {formatINR(Math.abs(shown))}
    </Text>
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
  // For an empty plan: every step shows, with these quick starts under their row.
  starters?: Partial<Record<FlowStep, ReactNode>>;
}

export function MoneyFlow({ overview, onIncome, onRecurring, onReserve, onSpent, starters }: MoneyFlowProps) {
  const { totals, freePaise, perDayPaise, daysLeft, period, todayKey, salaryDay } = overview;
  const rounded = Math.round(freePaise / 100) * 100;
  const noIncome = totals.incomePaise === 0;
  // With no income there is no real free amount, so it is never "over".
  const over = freePaise < 0 && !noIncome;
  const rows = flowRows(totals, starters !== undefined);

  const paid = overview.due.filter((item) => item.state === DueState.Paid || item.state === DueState.Assumed).length;
  const counted = overview.due.filter((item) => item.state !== DueState.Skipped).length;
  const goals = overview.reserves.filter((reserve) => reserve.partPaise > 0).map((reserve) => reserve.future.name);
  let incomeName = overview.incomes.length === 1 ? overview.incomes[0].name : 'Income';
  if (overview.incomes.length === 0) incomeName = 'Salary';

  const days = `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'}`;
  const pace = salaryDay ? `${days} to payday` : `${days} left`;
  let caption = `≈ ${formatINR(perDayPaise)} a day · ${pace}`;
  if (over) caption = `More than your income · ${pace}`;
  if (noIncome) caption = 'Add your income to see what is really free';

  const text: Record<FlowStep, StepText> = {
    [FlowStep.Income]: { label: incomeName, color: FLOW_COLORS.income, sign: '', onPress: onIncome },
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
    <Animated.View entering={enter()} style={[styles.card, over && styles.cardOver]}>
      <View style={styles.top}>
        <Text style={styles.kicker}>{over ? 'OVER PLAN' : 'FREE TO SPEND'}</Text>
        <View style={styles.periodChip}>
          <SymbolView name="calendar" size={12} tintColor={colors.textMuted} />
          <Text style={styles.periodText}>{periodLabel(period.start, period.end, todayKey)}</Text>
        </View>
      </View>

      {noIncome ? (
        <Text style={[styles.amount, styles.amountUnknown]} accessibilityLabel="Free to spend, not known yet">
          ₹ —
        </Text>
      ) : (
        <FreeAmount rounded={rounded} over={over} />
      )}
      <Animated.Text key={caption} entering={fadeIn()} style={[styles.caption, over && styles.captionOver]}>
        {caption}
      </Animated.Text>

      <View style={styles.flow}>
        {rows.map((row) => {
          const step = text[row.step];
          const isFree = row.step === FlowStep.Free;
          // An empty income or plan part asks to be added instead of showing ₹0.
          const blank = row.amountPaise === 0 && row.step !== FlowStep.Spent && !isFree;
          const amount = isFree && noIncome ? '—' : `${step.sign}${formatINR(row.amountPaise)}`;
          const detail = blank ? 'Add' : step.detail;
          return (
            <View key={row.step}>
              {isFree ? <View style={styles.rule} /> : null}
              <Pressable
                accessibilityRole={step.onPress ? 'button' : undefined}
                accessibilityLabel={`${step.label}, ${blank ? '' : `${amount}, `}${detail ?? ''}`}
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
                  {detail ? (
                    <Text style={[styles.detail, blank && styles.detailAdd]} numberOfLines={1}>
                      {detail}
                    </Text>
                  ) : (
                    <View style={styles.spacer} />
                  )}
                  {!blank ? <Text style={[styles.value, isFree && styles.valueStrong, isFree && { color: step.color }]}>{amount}</Text> : null}
                  {step.chevron || blank ? <SymbolView name="chevron.right" size={11} weight="semibold" tintColor={colors.textMuted} /> : null}
                </View>
                {!noIncome ? <FlowBar row={row} color={step.color} /> : null}
              </Pressable>
              {starters?.[row.step]}
            </View>
          );
        })}
      </View>
    </Animated.View>
  );
}
