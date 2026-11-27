import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { AppState, Settings } from 'react-native';

import { deleteExpenseAndUnpay } from '@/features/plan/recurring-payments';
import { showToast } from '@/shared/toast/toast.store';

import { markProcessed, QUEUE_KEY, readPendingMessages } from './bank-message-queue';
import { processBankMessages, summaryMessage, type ProcessSummary } from './process-bank-messages';
import { extractFromSms } from './sms-extractor';

let running = false;
let runAgain = false;

function announce(summary: ProcessSummary) {
  const message = summaryMessage(summary);
  if (!message) return;
  if (summary.saved.length === 0) {
    showToast({ message });
    return;
  }
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  const savedIds = summary.saved.map((row) => row.id);
  showToast({ message, actionLabel: 'Undo', onAction: () => savedIds.forEach(deleteExpenseAndUnpay) });
}

// One run at a time; an SMS that arrives during a run starts another run.
async function readQueue() {
  if (running) {
    runAgain = true;
    return;
  }
  running = true;
  try {
    do {
      runAgain = false;
      const messages = readPendingMessages();
      if (messages.length > 0) {
        announce(await processBankMessages(messages, extractFromSms, markProcessed));
      }
    } while (runAgain);
  } catch (error: unknown) {
    console.warn('[bank-sms] could not read the queued SMS', error);
  } finally {
    running = false;
  }
}

// The model only runs while the app is on screen; in the background iOS may
// stop it half-way.
function readQueueIfActive() {
  if (AppState.currentState === 'active') void readQueue();
}

// Reads the bank SMS that the "Read Bank SMS" action queued: on launch, each
// time the app comes to the foreground, and when one arrives while it is open.
export function useBankMessages() {
  useEffect(() => {
    readQueueIfActive();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void readQueue();
    });
    const watchId = Settings.watchKeys(QUEUE_KEY, readQueueIfActive);
    return () => {
      subscription.remove();
      Settings.clearWatch(watchId);
    };
  }, []);
}
