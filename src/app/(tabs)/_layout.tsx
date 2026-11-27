import { NativeTabs } from 'expo-router/native-tabs';

import { useBankMessages } from '@/features/bank-sms/use-bank-messages.hook';
import { useDailySummary } from '@/features/daily-summary/daily-summary-notifications';
import { Feature } from '@/features/flags/feature-flags';
import { useFeature } from '@/features/flags/use-feature.hook';
import { usePlanUpkeep } from '@/features/plan/use-plan-upkeep.hook';
import { useShortcutRequests } from '@/features/shortcut/use-shortcut-request.hook';
import { colors } from '@/shared/styles/tokens';

export default function TabsLayout() {
  // The tabs stay mounted under any sheet, so a shortcut run, a queued bank
  // SMS or a due recurring payment is seen everywhere.
  useShortcutRequests();
  useBankMessages();
  usePlanUpkeep();
  useDailySummary();
  const activitiesOn = useFeature(Feature.Activities);
  const splitOn = useFeature(Feature.Split);

  return (
    <NativeTabs tintColor={colors.accent}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>Add</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'plus.circle', selected: 'plus.circle.fill' }} />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="history">
        <NativeTabs.Trigger.Label>History</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="list.bullet" />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="insights">
        <NativeTabs.Trigger.Label>Insights</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'chart.pie', selected: 'chart.pie.fill' }} />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="activities" hidden={!activitiesOn}>
        <NativeTabs.Trigger.Label>Activities</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'flag', selected: 'flag.fill' }} />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger name="split" hidden={!splitOn}>
        <NativeTabs.Trigger.Label>Split</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
