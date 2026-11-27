import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Pressable, Text, View, type ColorValue } from 'react-native';
import Animated, { Easing, FadeIn, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import { formatINR } from '@/shared/utils/money';

import { FLOW_COLORS } from './money-flow.component';
import { styles } from './forecast.styles';
import { compactINR, monthShort, periodLabel } from './plan-format';
import type { ForecastMonth } from './plan.service';

const BAR_HEIGHT = 132;

interface Column {
  month: ForecastMonth;
  spendPaise: number; // actual for this month, the usual amount for later ones
  leftPaise: number;
  isCurrent: boolean;
}

function toColumns(forecast: ForecastMonth[], usualSpendPaise: number | null): Column[] {
  return forecast.map((month, index) => {
    const isCurrent = index === 0;
    const spendPaise = isCurrent ? month.spentPaise : (usualSpendPaise ?? 0);
    return { month, spendPaise, leftPaise: isCurrent ? month.freePaise : month.freePaise - spendPaise, isCurrent };
  });
}

function GrowingPart({ height, color, delay, faded }: { height: number; color: ColorValue; delay: number; faded?: boolean }) {
  const reduceMotion = useReducedMotion();
  const value = useSharedValue(reduceMotion ? height : 0);
  useEffect(() => {
    value.set(reduceMotion ? height : withDelay(delay, withTiming(height, { duration: 600, easing: Easing.out(Easing.cubic) })));
  }, [delay, height, reduceMotion, value]);
  const animatedStyle = useAnimatedStyle(() => ({ height: value.get() }));
  return <Animated.View style={[styles.part, { backgroundColor: color }, faded && styles.faded, animatedStyle]} />;
}

function Bar({ column, scale, index, selected, onPress }: { column: Column; scale: number; index: number; selected: boolean; onPress: () => void }) {
  const { month, spendPaise, leftPaise, isCurrent } = column;
  const px = (paise: number) => Math.max(0, Math.round(paise * scale));
  const committed = px(month.committedPaise);
  const spend = px(spendPaise);
  const free = px(Math.max(0, leftPaise));
  const over = leftPaise < 0;
  const delay = 80 + index * 70;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${monthShort(month.period.start)}: ${over ? `${formatINR(-leftPaise)} short` : `${formatINR(leftPaise)} left`}`}
      onPress={onPress}
      style={styles.column}>
      <View style={[styles.track, selected && styles.trackSelected]}>
        <View style={styles.stack}>
          {over ? <View style={styles.overCap} /> : null}
          <GrowingPart height={free} color={FLOW_COLORS.free} delay={delay + 160} />
          <GrowingPart height={spend} color={FLOW_COLORS.spent} delay={delay + 80} faded={!isCurrent} />
          <GrowingPart height={committed} color={FLOW_COLORS.recurring} delay={delay} />
        </View>
      </View>
      <Text style={[styles.monthLabel, selected && styles.monthSelected]}>{isCurrent ? 'Now' : monthShort(month.period.start)}</Text>
      <Text style={[styles.leftLabel, over && styles.leftOver]} numberOfLines={1}>
        {compactINR(leftPaise)}
      </Text>
    </Pressable>
  );
}

// The next six plan months: income, what is promised, usual spending, and
// what is left. Answers "can I afford this in March?" at a glance.
export function Forecast({ forecast, usualSpendPaise, todayKey }: { forecast: ForecastMonth[]; usualSpendPaise: number | null; todayKey: string }) {
  const [selected, setSelected] = useState(0);
  const columns = toColumns(forecast, usualSpendPaise);
  const peak = Math.max(1, ...columns.map((column) => Math.max(column.month.incomePaise, column.month.committedPaise + column.spendPaise)));
  const scale = BAR_HEIGHT / peak;
  const chosen = columns[selected] ?? columns[0];

  if (!chosen) return null;
  const { month } = chosen;
  const spendWord = chosen.isCurrent ? 'spent' : 'usual spend';

  return (
    <View style={styles.card}>
      <Animated.View key={selected} entering={FadeIn.duration(180)} style={styles.detail}>
        <Text style={styles.detailTitle}>{chosen.isCurrent ? 'This month' : periodLabel(month.period.start, month.period.end, todayKey)}</Text>
        <Text style={[styles.detailAmount, chosen.leftPaise < 0 && styles.leftOver]}>
          {chosen.leftPaise < 0 ? `${formatINR(-chosen.leftPaise)} short` : `${formatINR(chosen.leftPaise)} left`}
        </Text>
        <Text style={styles.detailLine}>
          {formatINR(month.incomePaise)} in · {formatINR(month.committedPaise)} promised · {formatINR(chosen.spendPaise)} {spendWord}
        </Text>
      </Animated.View>

      <View style={styles.chart}>
        {columns.map((column, index) => (
          <Bar
            key={column.month.period.start}
            column={column}
            scale={scale}
            index={index}
            selected={index === selected}
            onPress={() => {
              void Haptics.selectionAsync();
              setSelected(index);
            }}
          />
        ))}
      </View>

      <View style={styles.key}>
        <View style={styles.keyItem}>
          <View style={[styles.keyDot, { backgroundColor: FLOW_COLORS.recurring }]} />
          <Text style={styles.keyText}>Promised</Text>
        </View>
        <View style={styles.keyItem}>
          <View style={[styles.keyDot, styles.faded, { backgroundColor: FLOW_COLORS.spent }]} />
          <Text style={styles.keyText}>Spending</Text>
        </View>
        <View style={styles.keyItem}>
          <View style={[styles.keyDot, { backgroundColor: FLOW_COLORS.free }]} />
          <Text style={styles.keyText}>Left</Text>
        </View>
      </View>
      <Text style={styles.footnote}>
        {usualSpendPaise === null
          ? 'Later months show what is left before your day-to-day spending. Keep logging and Kharcha learns your usual spend.'
          : `Later months take off your usual spend of ${formatINR(usualSpendPaise)}, from your last few months.`}
      </Text>
    </View>
  );
}
