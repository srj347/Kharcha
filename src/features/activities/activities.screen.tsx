import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getOngoingActivity, listActivitySummaries } from '@/db/activities.repo';
import { useDbQuery } from '@/db/use-db-query.hook';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { TabScrollView } from '@/shared/components/tab-scroll-view.component';
import { useNow } from '@/shared/hooks/use-now.hook';
import { colors } from '@/shared/styles/tokens';

import { ActivityCard } from './activity-card.component';
import { ActivityExplainer, ActivityWays } from './activity-explainer.component';
import { ACTIVITY_TEMPLATES, openActivitiesGuide, openActivity, openActivityEditor } from './activity-navigation';
import { styles } from './activities.styles';

const TAB_BAR_SPACE = 96;

function loadActivities() {
  return { activities: listActivitySummaries({ includeDone: true }), ongoingId: getOngoingActivity()?.activity.id ?? null };
}

function openNew() {
  openActivityEditor();
}

function EmptyState() {
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyTitle}>See what each trip or goal cost</Text>
      <ActivityExplainer />
      <Text style={styles.sectionTitle}>START WITH</Text>
      <View style={styles.templates}>
        {ACTIVITY_TEMPLATES.map((template) => (
          <Pressable
            key={template.name}
            accessibilityRole="button"
            accessibilityLabel={`New activity: ${template.name}`}
            onPress={() => openActivityEditor({ template })}
            style={({ pressed }) => [styles.template, pressed && styles.pressed]}>
            <CategoryIcon icon={template.icon} tint={template.tint} size="small" />
            <Text style={styles.templateText}>{template.name}</Text>
          </Pressable>
        ))}
      </View>
      <ActivityWays />
    </View>
  );
}

export function ActivitiesScreen() {
  const insets = useSafeAreaInsets();
  const now = useNow();
  const { activities, ongoingId } = useDbQuery(loadActivities, 'activities-tab');
  const open = activities.filter((activity) => !activity.done);
  const done = activities.filter((activity) => activity.done);
  // The ongoing activity first: it is the one the user is living now.
  const ordered = [...open.filter((activity) => activity.id === ongoingId), ...open.filter((activity) => activity.id !== ongoingId)];

  return (
    <TabScrollView style={styles.container} contentContainerStyle={[styles.content, { paddingTop: 12, paddingBottom: insets.bottom + TAB_BAR_SPACE }]}>
      <View style={styles.top}>
        <Text style={styles.title} accessibilityRole="header">
          Activities
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="New activity" onPress={openNew} style={styles.addButton}>
          <SymbolView name="plus" size={18} weight="semibold" tintColor={colors.text} />
        </Pressable>
      </View>

      {activities.length === 0 ? <EmptyState /> : null}

      {ordered.map((activity) => (
        <ActivityCard key={activity.id} activity={activity} ongoing={activity.id === ongoingId} now={now} onPress={openActivity} />
      ))}

      {done.length > 0 ? (
        <>
          <Text style={styles.sectionTitle} accessibilityRole="header">
            DONE
          </Text>
          {done.map((activity) => (
            <ActivityCard key={activity.id} activity={activity} ongoing={false} now={now} onPress={openActivity} />
          ))}
        </>
      ) : null}

      {activities.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          onPress={openActivitiesGuide}
          hitSlop={8}
          style={({ pressed }) => [styles.guideLink, pressed && styles.guideLinkPressed]}>
          <SymbolView name="questionmark.circle" size={16} tintColor={colors.accent} />
          <Text style={styles.guideLinkText}>How activities work</Text>
        </Pressable>
      ) : null}
    </TabScrollView>
  );
}
