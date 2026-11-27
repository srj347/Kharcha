import { Stack } from 'expo-router';
import { ScrollView, Text, View } from 'react-native';

import { listActivitySummaries } from '@/db/activities.repo';
import type { ActivitySummary } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { HeaderButton } from '@/shared/components/header-button.component';
import { ListRow } from '@/shared/components/list-row.component';
import { formatINR } from '@/shared/utils/money';

import { openActivityEditor } from './activity-navigation';
import { styles } from './manage-activities.styles';

function openNewActivity() {
  openActivityEditor();
}

function AddButton() {
  return <HeaderButton label="Add" accessibilityLabel="Add activity" onPress={openNewActivity} />;
}

function ActivityRows({ items }: { items: ActivitySummary[] }) {
  return (
    <View>
      {items.map((activity, index) => (
        <ListRow
          key={activity.id}
          first={index === 0}
          last={index === items.length - 1}
          leading={<CategoryIcon icon={activity.icon} tint={activity.tint} size="small" />}
          label={activity.name}
          value={activity.count > 0 ? formatINR(activity.totalPaise) : undefined}
          onPress={() => openActivityEditor({ id: activity.id })}
        />
      ))}
    </View>
  );
}

export function ManageActivitiesScreen() {
  const activities = useDbQuery(() => listActivitySummaries({ includeDone: true }), 'manage-activities');
  const open = activities.filter((activity) => !activity.done);
  const done = activities.filter((activity) => activity.done);

  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.content}>
      <Stack.Screen options={{ headerRight: AddButton }} />
      {activities.length === 0 ? (
        <Text style={styles.empty}>No activities yet. Tap Add to make one, for example a trip, a temple visit or a fitness goal.</Text>
      ) : null}
      {open.length > 0 ? <ActivityRows items={open} /> : null}
      {done.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>DONE</Text>
          <ActivityRows items={done} />
        </>
      ) : null}
      <Text style={styles.footnote}>
        When you name an open activity, the AI adds the expense to it, for example “lunch in Goa 800”. Done activities keep their expenses but leave the pickers.
      </Text>
    </ScrollView>
  );
}
