import { router, Stack } from 'expo-router';
import { ScrollView } from 'react-native';

import { HeaderButton } from '@/shared/components/header-button.component';

import { ActivityExplainer, ActivityWays } from './activity-explainer.component';
import { styles } from './activities-guide.styles';

// Opened by a link, the guide can be the only screen; then go to the tab.
function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/activities');
}

function DoneButton() {
  return <HeaderButton label="Done" onPress={close} />;
}

// The empty tab's explanation, for people who already have activities.
export function ActivitiesGuideScreen() {
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" style={styles.scroll} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: 'How activities work', headerRight: DoneButton }} />
      <ActivityExplainer />
      <ActivityWays />
    </ScrollView>
  );
}
