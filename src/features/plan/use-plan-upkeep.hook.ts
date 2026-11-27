import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { Feature } from '@/features/flags/feature-flags';
import { useFeature } from '@/features/flags/use-feature.hook';
import { showToast } from '@/shared/toast/toast.store';
import { formatINR } from '@/shared/utils/money';

import { syncPlanReminders } from './plan-reminders';
import { catchUpRecurring, undoLogged, type LoggedPayment } from './recurring-payments';

function announce(logged: LoggedPayment[]) {
  if (logged.length === 0) return;
  const total = logged.reduce((sum, payment) => sum + payment.transaction.amountPaise, 0);
  const [first] = logged;
  const message =
    logged.length === 1 ? `Logged ${first.transaction.note} · ${formatINR(total)}` : `Logged ${logged.length} recurring payments · ${formatINR(total)}`;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  showToast({ message, actionLabel: 'Undo', onAction: () => undoLogged(logged) });
}

// Also run after a recurring payment is saved, so one due today is logged at once.
export function runPlanUpkeep() {
  try {
    announce(catchUpRecurring(Date.now()));
  } catch (error: unknown) {
    console.warn('[plan] could not log due payments', error);
  }
  void syncPlanReminders();
}

// While the plan is on: logs recurring payments whose date has come, and
// schedules reminders again. Runs on launch and each return to the foreground.
export function usePlanUpkeep() {
  const planOn = useFeature(Feature.Plan);

  useEffect(() => {
    // Turned off: this removes the scheduled reminders.
    if (!planOn) {
      void syncPlanReminders();
      return;
    }
    if (AppState.currentState === 'active') runPlanUpkeep();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') runPlanUpkeep();
    });
    return () => subscription.remove();
  }, [planOn]);
}
