import * as Haptics from 'expo-haptics';

import { getDefaultPaymentMethodId } from '@/db/payment-methods.repo';
import { addTransaction, deleteTransaction, type NewTransaction } from '@/db/transactions.repo';
import type { TransactionRow } from '@/db/types';
import { showToast } from '@/shared/toast/toast.store';
import { formatINR } from '@/shared/utils/money';

export function describeSaved(row: Pick<TransactionRow, 'amountPaise' | 'categoryName' | 'note'>): string {
  const parts = [formatINR(row.amountPaise), row.categoryName];
  if (row.note) parts.push(row.note);
  return parts.join(' · ');
}

// Saves an expense, confirms it with a haptic and an Undo toast. Used by the
// keypad sheet, the confirm card and voice auto-save. The toast names the
// activity, and a payment method other than the default, so the user sees at
// once what the AI chose.
export function saveExpense(input: NewTransaction): TransactionRow {
  const saved = addTransaction(input);
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  const activity = saved.activityName ? ` · in ${saved.activityName}` : '';
  const payment = saved.paymentMethodLabel && saved.paymentMethodId !== getDefaultPaymentMethodId() ? ` · ${saved.paymentMethodLabel}` : '';
  showToast({
    message: `Saved ${describeSaved(saved)}${activity}${payment}`,
    actionLabel: 'Undo',
    onAction: () => deleteTransaction(saved.id),
  });
  return saved;
}
