import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';

import { getPaymentMethod } from '@/db/payment-methods.repo';
import { listFutureExpenses, listIncomes, listOccurrences, listRecurring } from '@/db/plan.repo';
import { Feature, isFeatureOn } from '@/features/flags/feature-flags';
import { pillLabel } from '@/features/payments/payment-format';
import { addDays, dayKey, fromDayKey } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

import { relativeDay } from './plan-format';
import { DueState, dueItems, indexOccurrences, periodContaining, reservedThrough, salaryDayOf } from './plan-math';
import { cardBillsDue } from './plan.service';

// Local reminders only; nothing leaves the phone. iOS keeps at most 64
// pending local notifications per app, so Kharcha schedules the next few weeks
// again on every app open and after every plan edit.

const ID_PREFIX = 'plan.';
const WINDOW_DAYS = 45;
const MAX_SCHEDULED = 50;
const REMIND_HOUR = 9;
const FUTURE_REMIND_DAYS = 7;
const CARD_REMIND_DAYS = 3;

interface Reminder {
  id: string;
  at: number;
  title: string;
  body: string;
  url: string;
}

function atHour(key: string, daysBefore: number): number {
  const date = addDays(fromDayKey(key), -daysBefore);
  date.setHours(REMIND_HOUR);
  return date.getTime();
}

function accountText(methodId: string | null): string {
  const method = methodId ? getPaymentMethod(methodId) : null;
  return method ? ` · from ${pillLabel(method)}` : '';
}

function buildReminders(now: number): Reminder[] {
  const todayKey = dayKey(now);
  const endKey = dayKey(addDays(fromDayKey(todayKey), WINDOW_DAYS).getTime());
  const salaryDay = salaryDayOf(listIncomes());
  const reminders: Reminder[] = [];

  const recurring = listRecurring().filter((payment) => payment.remindDays !== null);
  dueItems(recurring, indexOccurrences(listOccurrences(todayKey, endKey)), todayKey, endKey, todayKey)
    .filter((item) => item.state === DueState.Upcoming || item.state === DueState.Due)
    .forEach((item) => {
      const { recurring: payment, dueOn } = item;
      const at = atHour(dueOn, payment.remindDays ?? 0);
      const amount = payment.amountVaries ? `about ${formatINR(payment.amountPaise)}` : formatINR(payment.amountPaise);
      const logged = payment.autoLog && !payment.amountVaries ? ' Kharcha logs it on the day.' : '';
      reminders.push({
        id: `${ID_PREFIX}r.${payment.id}.${dueOn}`,
        at,
        title: `${payment.name} · ${amount}`,
        body: `Due ${relativeDay(dueOn, dayKey(at)).toLowerCase()}${accountText(payment.paymentMethodId)}.${logged}`,
        url: `/recurring?id=${payment.id}`,
      });
    });

  listFutureExpenses()
    .filter((future) => future.doneOn === null && future.dueOn >= todayKey && future.dueOn < endKey)
    .forEach((future) => {
      const saved = reservedThrough(future, periodContaining(todayKey, salaryDay), salaryDay);
      reminders.push({
        id: `${ID_PREFIX}f.${future.id}`,
        at: atHour(future.dueOn, FUTURE_REMIND_DAYS),
        title: `${future.name} in a week`,
        body: `${formatINR(saved)} of ${formatINR(future.amountPaise)} set aside.`,
        url: `/future-expense?id=${future.id}`,
      });
    });

  cardBillsDue(todayKey, endKey)
    .filter((bill) => !bill.paid && bill.amountPaise > 0)
    .forEach((bill) => {
      reminders.push({
        id: `${ID_PREFIX}c.${bill.method.id}.${bill.dueOn}`,
        at: atHour(bill.dueOn, CARD_REMIND_DAYS),
        title: `${bill.method.label} bill · ${formatINR(bill.amountPaise)}`,
        body: `Due in ${CARD_REMIND_DAYS} days.${bill.typedPaise === null ? ' From the spends logged on this card.' : ''}`,
        url: `/settings/payment-method?id=${bill.method.id}`,
      });
    });

  return reminders
    .filter((reminder) => reminder.at > now)
    .sort((a, b) => a.at - b.at)
    .slice(0, MAX_SCHEDULED);
}

async function cancelPlanReminders(): Promise<void> {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled.filter((request) => request.identifier.startsWith(ID_PREFIX)).map((request) => Notifications.cancelScheduledNotificationAsync(request.identifier)),
  );
}

let syncing: Promise<void> | null = null;
let syncAgain = false;

async function sync(): Promise<void> {
  await cancelPlanReminders();
  if (!isFeatureOn(Feature.Plan)) return;
  const permission = await Notifications.getPermissionsAsync();
  if (!permission.granted) return;
  const reminders = buildReminders(Date.now());
  await Promise.all(
    reminders.map((reminder) =>
      Notifications.scheduleNotificationAsync({
        identifier: reminder.id,
        content: { title: reminder.title, body: reminder.body, data: { url: reminder.url } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder.at },
      }),
    ),
  );
}

// Replaces all plan reminders. One run at a time; a call during a run runs
// once more after it.
export async function syncPlanReminders(): Promise<void> {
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
      console.warn('[plan] could not schedule reminders', error);
    } finally {
      syncing = null;
    }
  })();
  return syncing;
}

// Asks once, when the user first saves a reminder. Returns true when allowed.
export async function askForReminders(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted || !current.canAskAgain) return current.granted;
  const answer = await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  return answer.granted;
}

// True when the user said no to notifications and iOS will not ask again:
// only Settings can turn them on.
export async function remindersBlocked(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  return !current.granted && !current.canAskAgain;
}

function openFrom(response: Notifications.NotificationResponse | null | undefined) {
  if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
  const data = response.notification.request.content.data;
  const url = data?.url;
  if (typeof url !== 'string' || !url.startsWith('/')) return;
  // A tab (daily summary): dismissTo closes any open sheet on the way;
  // push would open the tab inside the sheet.
  if (data?.tab === true) router.dismissTo(url as Href);
  else router.push(url as Href);
}

// Shows reminders while the app is open, and opens the payment when the user
// taps one. Call once, from the root layout.
export function setUpReminderHandling(): () => void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  // A tap that launched the app.
  void Notifications.getLastNotificationResponseAsync().then((response) => {
    openFrom(response);
    if (response) void Notifications.clearLastNotificationResponseAsync();
  });
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    openFrom(response);
    void Notifications.clearLastNotificationResponseAsync();
  });
  return () => subscription.remove();
}
