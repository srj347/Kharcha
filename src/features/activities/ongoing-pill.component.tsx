import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { getOngoingActivity, setOngoingActivity } from '@/db/activities.repo';
import { useDbQuery } from '@/db/use-db-query.hook';
import { Feature } from '@/features/flags/feature-flags';
import { useFeature } from '@/features/flags/use-feature.hook';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { colors } from '@/shared/styles/tokens';
import { showToast } from '@/shared/toast/toast.store';

import { openActivity } from './activity-navigation';
import { styles } from './ongoing-pill.styles';

// In the Add tab header: shows the activity that new expenses join, and stops
// it with one tap. It sits in the header row, so the voice area keeps its space.
export function OngoingPill() {
  const activitiesOn = useFeature(Feature.Activities);
  const ongoing = useDbQuery(() => getOngoingActivity(), 'ongoing-activity');
  if (!activitiesOn || !ongoing) return null;
  const { activity, since } = ongoing;

  function stop() {
    void Haptics.selectionAsync();
    setOngoingActivity(null);
    showToast({ message: `Stopped adding to ${activity.name}`, actionLabel: 'Undo', onAction: () => setOngoingActivity(activity.id, since) });
  }

  return (
    <View style={styles.pill}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`New expenses go to ${activity.name}`}
        accessibilityHint="Opens the activity"
        onPress={() => openActivity(activity.id)}
        hitSlop={{ top: 4, bottom: 4 }}
        style={styles.main}>
        <CategoryIcon icon={activity.icon} tint={activity.tint} size="small" />
        <Text style={styles.name} numberOfLines={1}>
          {activity.name}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Stop adding to ${activity.name}`}
        onPress={stop}
        hitSlop={{ top: 4, bottom: 4, right: 6 }}
        style={styles.stop}>
        <SymbolView name="xmark" size={11} weight="bold" tintColor={colors.accent} />
      </Pressable>
    </View>
  );
}
