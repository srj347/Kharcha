import * as Haptics from 'expo-haptics';
import { ActionSheetIOS, Alert } from 'react-native';

import { setCardBillAmount } from '@/db/plan.repo';
import { openPaymentMethod } from '@/features/payments/payment-navigation';
import { showToast } from '@/shared/toast/toast.store';
import { formatINR, paiseToInputText, parseAmountInput } from '@/shared/utils/money';

import { openRecurring } from './plan-navigation';
import { DueState, type DueItem } from './plan-math';
import { syncPlanReminders } from './plan-reminders';
import type { CardBill } from './plan.service';
import { markPaid, resetDue, skipDue } from './recurring-payments';

function done(message: string, undo: () => void) {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  showToast({ message, actionLabel: 'Undo', onAction: undo });
  void syncPlanReminders();
}

// One prompt with the amount filled in: a tap on "Mark paid" when it is the
// same, or one edit when it was different.
export function markDuePaid(item: DueItem) {
  const { recurring, dueOn } = item;
  Alert.prompt(
    `${recurring.name} paid?`,
    recurring.autoLog ? 'Kharcha adds it to your expenses.' : 'It stays out of your expenses, as you chose.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Mark paid',
        isPreferred: true,
        onPress: (text?: string) => {
          const amountPaise = parseAmountInput((text ?? '').replace(/[,\s₹]/g, ''));
          if (amountPaise === null) {
            Alert.alert('Enter an amount', 'Enter the amount you paid, up to ₹99,99,999.');
            return;
          }
          const transaction = markPaid(recurring.id, dueOn, amountPaise, Date.now());
          done(`${recurring.name} paid · ${formatINR(amountPaise)}`, () => resetDue(recurring.id, dueOn, transaction?.id ?? null));
        },
      },
    ],
    'plain-text',
    paiseToInputText(item.amountPaise),
    'decimal-pad',
  );
}

function skip(item: DueItem) {
  skipDue(item.recurring.id, item.dueOn);
  done(`${item.recurring.name} skipped this time`, () => resetDue(item.recurring.id, item.dueOn, null));
}

function unpay(item: DueItem) {
  const logged = item.transactionId !== null;
  Alert.alert(
    `Mark ${item.recurring.name} as not paid?`,
    logged ? 'Its expense is deleted from History too.' : 'It counts as still due.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Not paid',
        style: logged ? 'destructive' : 'default',
        onPress: () => {
          resetDue(item.recurring.id, item.dueOn, item.transactionId);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          void syncPlanReminders();
        },
      },
    ],
  );
}

// The long-press menu of a due date.
export function showDueActions(item: DueItem, options: { openDetail?: boolean } = {}) {
  const actions: { label: string; run: () => void; destructive?: boolean }[] = [];
  if (item.state === DueState.Paid) actions.push({ label: 'Mark as not paid', run: () => unpay(item), destructive: true });
  else if (item.state === DueState.Skipped) actions.push({ label: 'Undo skip', run: () => resetDue(item.recurring.id, item.dueOn, null) });
  else {
    actions.push({ label: 'Mark paid', run: () => markDuePaid(item) });
    actions.push({ label: 'Skip this time', run: () => skip(item) });
  }
  if (options.openDetail ?? true) actions.push({ label: `Open ${item.recurring.name}`, run: () => openRecurring(item.recurring.id) });
  const labels = [...actions.map((action) => action.label), 'Cancel'];
  const destructiveIndex = actions.findIndex((action) => action.destructive);
  ActionSheetIOS.showActionSheetWithOptions(
    { title: item.recurring.name, options: labels, cancelButtonIndex: labels.length - 1, destructiveButtonIndex: destructiveIndex >= 0 ? destructiveIndex : undefined },
    (index) => actions[index]?.run(),
  );
}

// A card bill in "Coming up": type the real amount when the bill arrives.
export function showCardBillActions(bill: CardBill) {
  const actions: { label: string; run: () => void }[] = [
    { label: bill.typedPaise === null ? 'Enter the bill amount' : 'Change the bill amount', run: () => promptBillAmount(bill) },
  ];
  if (bill.typedPaise !== null) actions.push({ label: 'Use logged spends', run: () => setCardBillAmount(bill.method.id, bill.dueOn, null) });
  actions.push({ label: `Open ${bill.method.label}`, run: () => openPaymentMethod(bill.method.id) });
  const labels = [...actions.map((action) => action.label), 'Cancel'];
  ActionSheetIOS.showActionSheetWithOptions(
    { title: `${bill.method.label} bill`, message: `${formatINR(bill.loggedPaise)} logged on this card in the bill cycle.`, options: labels, cancelButtonIndex: labels.length - 1 },
    (index) => actions[index]?.run(),
  );
}

function promptBillAmount(bill: CardBill) {
  Alert.prompt(
    'Bill amount',
    'Spends you did not log here are taken out of this month’s free-to-spend.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Save',
        isPreferred: true,
        onPress: (text?: string) => {
          const amountPaise = parseAmountInput((text ?? '').replace(/[,\s₹]/g, ''));
          if (amountPaise === null) {
            Alert.alert('Enter an amount', 'Enter the bill amount, up to ₹99,99,999.');
            return;
          }
          setCardBillAmount(bill.method.id, bill.dueOn, amountPaise);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          void syncPlanReminders();
        },
      },
    ],
    'plain-text',
    paiseToInputText(bill.amountPaise || 100),
    'decimal-pad',
  );
}
