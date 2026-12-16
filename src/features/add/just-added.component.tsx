import { router } from 'expo-router';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { listTransactions } from '@/db/transactions.repo';
import { useDbQuery } from '@/db/use-db-query.hook';
import { itemCountLabel } from '@/features/bills/bill-format';
import { TransactionRowItem } from '@/shared/components/transaction-row.component';
import { useNow } from '@/shared/hooks/use-now.hook';
import { enter, exit, landed, layout } from '@/shared/motion/motion';
import { useSeenValue } from '@/shared/motion/use-seen-value.hook';
import { dayKey, formatDayLabel, formatTime } from '@/shared/utils/date';

import { styles } from './just-added.styles';

const JUST_ADDED_COUNT = 3;
const RECENT_MS = 2 * 60 * 1000;

function describeWhen(occurredAt: number, createdAt: number, now: number): string {
  if (now - createdAt < RECENT_MS) return 'just now';
  const key = dayKey(occurredAt);
  return key === dayKey(now) ? formatTime(occurredAt) : formatDayLabel(key, now);
}

function openEntry(id: string) {
  router.push({ pathname: '/entry', params: { id } });
}

// The last few expenses. A new expense lands at the top with a small bounce
// and the others move down; an undone one fades out. An expense saved from
// the keypad sheet lands when the sheet closes, where the user can see it.
export function JustAdded({ count = JUST_ADDED_COUNT }: { count?: number }) {
  const rows = useSeenValue(useDbQuery(() => listTransactions({ limit: count }), `just-added-${count}`));
  const now = useNow();

  if (rows.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>Your expenses will show here.</Text>
      </View>
    );
  }

  return (
    <Animated.View entering={enter()} style={styles.container}>
      <Text style={styles.heading} accessibilityRole="header">
        JUST ADDED
      </Text>
      <Animated.View layout={layout()} style={styles.card}>
        {rows.map((row, index) => (
          <Animated.View key={row.id} entering={landed()} exiting={exit()} layout={layout()}>
            {index > 0 ? <View style={styles.divider} /> : null}
            <TransactionRowItem
              row={row}
              meta={[row.categoryName, itemCountLabel(row.billItemCount), describeWhen(row.occurredAt, row.createdAt, now)].filter(Boolean).join(' · ')}
              onPress={openEntry}
            />
          </Animated.View>
        ))}
      </Animated.View>
    </Animated.View>
  );
}
