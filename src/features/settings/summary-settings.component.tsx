import { DatePicker, Host } from '@expo/ui/swift-ui';
import { Linking, Pressable, Switch, Text, View } from 'react-native';

import { useDbQuery } from '@/db/use-db-query.hook';
import { turnOnDailySummary } from '@/features/daily-summary/daily-summary-notifications';
import {
  getSummaryChoice,
  getSummaryMinutes,
  minutesOf,
  setSummaryMinutes,
  setSummaryOn,
  SummaryChoice,
  summaryTimeLabel,
  timeOfDay,
} from '@/features/daily-summary/daily-summary-settings';
import { NotificationAccess, useNotificationAccess } from '@/features/daily-summary/use-notification-access.hook';
import { ListRow } from '@/shared/components/list-row.component';
import { colors } from '@/shared/styles/tokens';

import { styles } from './settings.styles';

function openIosSettings() {
  void Linking.openSettings();
}

function changeTime(date: Date) {
  setSummaryMinutes(minutesOf(date));
}

// Settings › Daily summary: on or off, and the time of day.
export function SummarySettings() {
  const summary = useDbQuery(() => ({ on: getSummaryChoice() === SummaryChoice.On, minutes: getSummaryMinutes() }), 'summary-settings');
  const { access, refresh } = useNotificationAccess();
  const blocked = access === NotificationAccess.Blocked;
  const on = summary.on && !blocked;

  async function toggle(value: boolean) {
    if (!value) {
      setSummaryOn(false);
      return;
    }
    if (blocked) {
      openIosSettings();
      return;
    }
    if (!(await turnOnDailySummary())) refresh();
  }

  return (
    <>
      <Text style={styles.sectionTitle}>DAILY SUMMARY</Text>
      <View style={styles.group}>
        <ListRow
          first
          last={!on}
          symbol="bell.badge"
          label="Daily summary"
          trailing={<Switch style={{ alignSelf: 'center' }} value={on} onValueChange={toggle} trackColor={{ true: colors.accent }} accessibilityLabel="Daily summary" />}
        />
        {on ? (
          <ListRow
            last
            symbol="clock"
            label="Time"
            trailing={
              <Host matchContents>
                <DatePicker selection={timeOfDay(summary.minutes)} displayedComponents={['hourAndMinute']} onDateChange={changeTime} />
              </Host>
            }
          />
        ) : null}
      </View>
      {blocked ? (
        <Pressable accessibilityRole="link" onPress={openIosSettings}>
          <Text style={[styles.footnote, styles.warning]}>Notifications are off for Kharcha. Tap to turn them on in Settings.</Text>
        </Pressable>
      ) : (
        <Text style={styles.footnote}>
          {on
            ? `Every day at ${summaryTimeLabel(summary.minutes)}, see what you logged that day and add what you missed. Bank SMS count once Kharcha has opened.`
            : 'A notification each night with what you logged that day, so you can add what you missed.'}
        </Text>
      )}
    </>
  );
}
