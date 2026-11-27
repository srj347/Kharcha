import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { subscribeDataVersion } from '@/db/data-version';
import { daySpends } from '@/db/transactions.repo';
import { askForReminders } from '@/features/plan/plan-reminders';
import { dayKey } from '@/shared/utils/date';

import { buildDailySummary, planSummaries } from './daily-summary';
import { getSummaryChoice, getSummaryMinutes, setSummaryOn, SummaryChoice } from './daily-summary-settings';

// iOS shows the text a local notification had when it was scheduled. So the
// app writes today's summary again after every database write and each time it
// comes to the foreground. Bank SMS still in the Shortcut queue are not in it.

const ID_PREFIX = 'daily.';
const WRITE_DELAY_MS = 800; // an SMS batch or an import writes many times

let lastPlan = '';

async function cancelSummaries(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled.filter((request) => request.identifier.startsWith(ID_PREFIX)).map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)),
  );
}

async function sync(): Promise<void> {
  const now = Date.now();
  const on = getSummaryChoice() === SummaryChoice.On && (await Notifications.getPermissionsAsync()).granted;
  const summaries = on ? planSummaries(now, getSummaryMinutes(), buildDailySummary(daySpends(dayKey(now)))) : [];
  const plan = JSON.stringify(summaries);
  if (plan === lastPlan) return;
  await cancelSummaries();
  await Promise.all(
    summaries.map((summary) =>
      Notifications.scheduleNotificationAsync({
        identifier: summary.id,
        content: { title: summary.title, body: summary.body, data: { url: summary.url, tab: true } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: summary.at },
      }),
    ),
  );
  lastPlan = plan;
}

let syncing: Promise<void> | null = null;
let syncAgain = false;

// Replaces the scheduled summaries. One run at a time; a call during a run
// runs once more after it.
export async function syncDailySummary(): Promise<void> {
  if (syncing) {
    syncAgain = true;
    return syncing;
  }
  syncing = (async () => {
    try {
      do {
        syncAgain = false;
        await sync();
      } while (syncAgain);
    } catch (error: unknown) {
      lastPlan = '';
      console.warn('[daily summary] could not schedule', error);
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

// Asks iOS for permission when needed. Returns true when the summary is on.
export async function turnOnDailySummary(): Promise<boolean> {
  const allowed = await askForReminders();
  if (allowed) setSummaryOn(true); // the write schedules it
  return allowed;
}

// Keeps the summaries current while the app runs. Call once, from the tabs.
export function useDailySummary() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    function later() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void syncDailySummary(), WRITE_DELAY_MS);
    }
    void syncDailySummary();
    const unsubscribe = subscribeDataVersion(later);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void syncDailySummary();
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
      subscription.remove();
    };
  }, []);
}
