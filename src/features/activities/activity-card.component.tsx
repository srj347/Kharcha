import { Pressable, Text, View } from 'react-native';

import type { ActivitySummary } from '@/db/types';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { formatINR } from '@/shared/utils/money';

import { styles } from './activity-card.styles';
import { budgetStatus, describeSummary } from './activity-math';

interface ActivityCardProps {
  activity: ActivitySummary;
  ongoing: boolean;
  now: number;
  onPress: (id: string) => void;
}

export function ActivityCard({ activity, ongoing, now, onPress }: ActivityCardProps) {
  const budget = budgetStatus(activity.totalPaise, activity.budgetPaise);
  const meta = describeSummary(activity, now);
  const total = formatINR(activity.totalPaise);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${activity.name}, ${total}, ${meta}${ongoing ? ', adding new expenses' : ''}${budget ? `, ${budget.label}` : ''}`}
      onPress={() => onPress(activity.id)}
      style={({ pressed }) => [styles.card, ongoing && styles.cardOngoing, activity.done && styles.cardDone, pressed && styles.pressed]}>
      <View style={styles.row}>
        <CategoryIcon icon={activity.icon} tint={activity.tint} />
        <View style={styles.text}>
          <Text style={styles.name} numberOfLines={1}>
            {activity.name}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <Text style={styles.total}>{total}</Text>
      </View>
      {budget ? (
        <View style={styles.budget}>
          <View style={styles.track}>
            <View style={[styles.fill, budget.over && styles.fillOver, { width: `${Math.max(budget.fraction * 100, 2)}%` }]} />
          </View>
          <Text style={[styles.budgetLabel, budget.over && styles.budgetOver]}>{budget.label}</Text>
        </View>
      ) : null}
      {ongoing ? (
        <View style={styles.ongoing}>
          <View style={styles.dot} />
          <Text style={styles.ongoingText}>Adding new expenses here</Text>
        </View>
      ) : null}
    </Pressable>
  );
}
