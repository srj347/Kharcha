import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeOut } from 'react-native-reanimated';

import { countTransactions, daySpends } from '@/db/transactions.repo';
import { useDbQuery } from '@/db/use-db-query.hook';
import { useNow } from '@/shared/hooks/use-now.hook';
import { showToast } from '@/shared/toast/toast.store';
import { dayKey } from '@/shared/utils/date';

import { buildDailySummary, type SummaryContent } from './daily-summary';
import { turnOnDailySummary } from './daily-summary-notifications';
import { getSummaryChoice, getSummaryMinutes, setSummaryOn, SummaryChoice, summaryTimeLabel } from './daily-summary-settings';
import { styles } from './summary-offer.styles';
import { NotificationAccess, useNotificationAccess } from './use-notification-access.hook';

const APP_ICON = require('../../../assets/images/icon.png');

function notNow() {
  void Haptics.selectionAsync();
  setSummaryOn(false);
}

export interface SummaryOfferState {
  time: string;
  preview: SummaryContent;
  refresh: () => void;
}

// The offer shows after the first expense, until the user chooses, and only
// while iOS can still show notifications. Null when it is hidden.
export function useSummaryOffer(): SummaryOfferState | null {
  const today = dayKey(useNow());
  const offer = useDbQuery(
    () => ({
      show: getSummaryChoice() === SummaryChoice.NotChosen && countTransactions() > 0,
      minutes: getSummaryMinutes(),
      preview: buildDailySummary(daySpends(today)),
    }),
    `summary-offer-${today}`,
  );
  const { access, refresh } = useNotificationAccess();
  if (!offer.show || access === NotificationAccess.Unknown || access === NotificationAccess.Blocked) return null;
  return { time: summaryTimeLabel(offer.minutes), preview: offer.preview, refresh };
}

// A card on the Add tab with the real notification the user would get tonight.
export function SummaryOffer({ offer }: { offer: SummaryOfferState }) {
  const { time, refresh } = offer;
  const [asking, setAsking] = useState(false);

  async function turnOn() {
    if (asking) return;
    setAsking(true);
    try {
      if (await turnOnDailySummary()) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        showToast({ message: `Daily summary on · every day at ${time}` });
      } else {
        refresh();
      }
    } finally {
      setAsking(false);
    }
  }

  return (
    <Animated.View entering={FadeInDown.springify().damping(18)} exiting={FadeOut.duration(160)} style={styles.card}>
      <Animated.View
        entering={FadeInDown.delay(180).springify().damping(16)}
        style={styles.preview}
        accessible
        accessibilityLabel={`Daily summary preview, ${time}: ${offer.preview.title}. ${offer.preview.body}`}>
        <Image source={APP_ICON} style={styles.icon} />
        <View style={styles.previewText}>
          <View style={styles.previewTop}>
            <Text style={styles.appName}>KHARCHA</Text>
            <Text style={styles.previewTime}>{time}</Text>
          </View>
          <Text style={styles.previewTitle} numberOfLines={1}>
            {offer.preview.title}
          </Text>
          <Text style={styles.previewBody} numberOfLines={2}>
            {offer.preview.body}
          </Text>
        </View>
      </Animated.View>

      <View style={styles.actions}>
        <Text style={styles.pitch} numberOfLines={2}>
          Get this every night
        </Text>
        <Pressable accessibilityRole="button" hitSlop={8} onPress={notNow} style={styles.textButton}>
          <Text style={styles.textButtonLabel}>Not now</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Turn on daily summary"
          accessibilityState={{ busy: asking }}
          onPress={turnOn}
          style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}>
          <Text style={styles.buttonText}>Turn on</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}
