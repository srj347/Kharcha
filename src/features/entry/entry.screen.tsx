import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { ActionSheetIOS, Alert, Keyboard, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ActivityNameError, createActivity, getActivity, listActivities } from '@/db/activities.repo';
import { getBill } from '@/db/bills.repo';
import { listCategoriesByUse } from '@/db/categories.repo';
import { getDefaultPaymentMethodId, getPaymentMethod, listPaymentMethods } from '@/db/payment-methods.repo';
import { addSmsReview, deleteSmsReview, getSmsReview } from '@/db/sms-reviews.repo';
import { deleteTransaction, getTransaction, updateTransaction } from '@/db/transactions.repo';
import { CATEGORY_TINTS, TransactionSource, type TransactionRow } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { ongoingActivityIdAt } from '@/features/activities/activity-hints';
import { openBillEditor } from '@/features/bills/bill-navigation';
import { deleteBillPhoto } from '@/features/bills/bill-photos';
import { Feature } from '@/features/flags/feature-flags';
import { useFeature } from '@/features/flags/use-feature.hook';
import { PaymentIcon } from '@/features/payments/payment-card.component';
import { pillLabel, shortLabel } from '@/features/payments/payment-format';
import { chooseKindToAdd } from '@/features/payments/payment-navigation';
import { splitFromParams, type SplitParams } from '@/features/split/sentence-split';
import { openSentenceSplit, openSplitDetail, openSplitEditor } from '@/features/split/split-navigation';
import { colors } from '@/shared/styles/tokens';
import { showToast } from '@/shared/toast/toast.store';
import { dayKey, formatDayLabel, withDay } from '@/shared/utils/date';
import { formatAmountInput, formatINR } from '@/shared/utils/money';

import { CategoryChips } from './category-chips.component';
import { styles } from './entry.styles';
import { Keypad } from './keypad.component';
import { learnFromCorrection } from './learn-correction';
import { describeSaved, saveExpense } from './save-expense';
import { useEntryForm } from './use-entry-form.hook';

const USAGE_WINDOW_MS = 60 * 24 * 60 * 60 * 1000;
const DATE_CHOICES = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface EntryParams extends SplitParams {
  [key: string]: string | undefined;
  id?: string; // edit an existing expense
  amountPaise?: string; // confirm a voice draft
  categoryId?: string;
  activityId?: string; // '' means none; missing means the ongoing activity
  paymentMethodId?: string; // '' means none; missing means the default
  note?: string;
  rawText?: string;
  source?: string;
  reviewId?: string; // finish a bank SMS from the check list
  occurredAt?: string; // ms since 1970; the time the SMS arrived
}

function toSource(value: string | undefined): TransactionSource {
  return value === TransactionSource.Voice || value === TransactionSource.Shortcut || value === TransactionSource.Sms
    ? value
    : TransactionSource.Manual;
}

function toOccurredAt(value: string | undefined): number {
  const time = Number(value);
  return Number.isFinite(time) && time > 0 ? time : Date.now();
}

function pinFirst<T extends { id: string }>(items: T[], id: string | null): T[] {
  const pinned = items.find((item) => item.id === id);
  return pinned ? [pinned, ...items.filter((item) => item.id !== id)] : items;
}

function initialFrom(params: EntryParams, existing: TransactionRow | null, defaultCategoryId: string | null) {
  if (existing) {
    return {
      amountPaise: existing.amountPaise,
      categoryId: existing.categoryId,
      activityId: existing.activityId,
      paymentMethodId: existing.paymentMethodId,
      note: existing.note,
      occurredAt: existing.occurredAt,
    };
  }
  const draftAmount = Number(params.amountPaise);
  const occurredAt = toOccurredAt(params.occurredAt);
  return {
    amountPaise: Number.isInteger(draftAmount) && draftAmount > 0 ? draftAmount : null,
    categoryId: params.rawText ? (params.categoryId ?? null) : (params.categoryId ?? defaultCategoryId),
    activityId: params.activityId === undefined ? ongoingActivityIdAt(occurredAt) : params.activityId || null,
    paymentMethodId: params.paymentMethodId === undefined ? getDefaultPaymentMethodId() : params.paymentMethodId || null,
    note: params.note ?? '',
    occurredAt,
  };
}

// A new activity gets the next colour, so new ones look different.
function nextTint(count: number) {
  return CATEGORY_TINTS[count % CATEGORY_TINTS.length];
}

export function EntryScreen() {
  const params = useLocalSearchParams<EntryParams>();
  const insets = useSafeAreaInsets();
  const categories = useDbQuery(() => listCategoriesByUse(Date.now() - USAGE_WINDOW_MS), 'entry-categories');
  const [existing] = useState(() => (params.id ? getTransaction(params.id) : null));
  const [initial] = useState(() => initialFrom(params, existing, categories[0]?.id ?? null));
  const form = useEntryForm(initial);
  const activitiesOn = useFeature(Feature.Activities);
  const splitOn = useFeature(Feature.Split);
  const activities = useDbQuery(() => listActivities(), 'entry-activities');
  // The chosen activity can be a done one, when an old expense is edited.
  const activityName = form.activityId
    ? (activities.find((activity) => activity.id === form.activityId)?.name ?? getActivity(form.activityId)?.name ?? null)
    : null;
  const paymentMethods = useDbQuery(() => listPaymentMethods(), 'entry-payment-methods');
  // The chosen method can be an archived one, when an old expense is edited.
  const paymentMethod = form.paymentMethodId
    ? (paymentMethods.find((method) => method.id === form.paymentMethodId) ?? getPaymentMethod(form.paymentMethodId))
    : null;
  // The category chosen when the sheet opened stays first, so it is visible.
  const orderedCategories = pinFirst(categories, initial.categoryId);

  // A bill's amount comes from its items: the keypad gives way to the items.
  const billItemCount = existing?.billItemCount ?? 0;
  const isConfirm = !existing && Boolean(params.rawText);
  // A split said with the expense ("split with Rahul"): applied once saved.
  const [sentenceSplit] = useState(() => (isConfirm ? splitFromParams(params) : null));
  const [review] = useState(() => (!existing && params.reviewId ? getSmsReview(params.reviewId) : null));
  const title = existing ? 'Edit expense' : review ? 'Check this bank SMS' : isConfirm ? 'Check this expense' : 'New expense';

  function close() {
    router.back();
  }

  // Writes the form. Returns the expense id, or null when the form is not
  // complete.
  function persist(): string | null {
    if (form.amountPaise === null || form.categoryId === null) return null;
    if (existing) {
      const { splitReset } = updateTransaction(existing.id, {
        amountPaise: form.amountPaise,
        categoryId: form.categoryId,
        activityId: form.activityId,
        paymentMethodId: form.paymentMethodId,
        note: form.note,
        occurredAt: form.occurredAt,
      });
      learnFromCorrection(form.note, existing.categoryId, form.categoryId);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const updated = getTransaction(existing.id);
      const splitNote = splitReset ? ' · split equally again' : '';
      showToast({ message: updated ? `Updated ${describeSaved(updated)}${splitNote}` : 'Updated' });
      return existing.id;
    }
    const saved = saveExpense({
      amountPaise: form.amountPaise,
      categoryId: form.categoryId,
      activityId: form.activityId,
      paymentMethodId: form.paymentMethodId,
      note: form.note,
      source: toSource(params.source),
      rawText: params.rawText ?? null,
      occurredAt: form.occurredAt,
    });
    if (review) deleteSmsReview(review.id);
    // A new expense typed by hand has no AI choice to correct.
    if (isConfirm) learnFromCorrection(form.note, initial.categoryId, form.categoryId);
    return saved.id;
  }

  function save() {
    const id = persist();
    if (id === null) return;
    close();
    if (sentenceSplit) openSentenceSplit(id, sentenceSplit);
  }

  // Saves the expense first (when it changed), so a split or a bill always
  // starts from a saved expense. Returns its id, or null.
  function persistIfChanged(): string | null {
    // An unchanged expense is not saved again, so no "Updated" toast shows.
    const changed =
      !existing ||
      existing.amountPaise !== form.amountPaise ||
      existing.categoryId !== form.categoryId ||
      existing.activityId !== form.activityId ||
      existing.paymentMethodId !== form.paymentMethodId ||
      existing.note !== form.note.trim() ||
      existing.occurredAt !== form.occurredAt;
    return changed ? persist() : existing.id;
  }

  function split() {
    Keyboard.dismiss();
    if (!form.canSave) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      showToast({ message: 'Enter the amount and pick a category, then split it.' });
      return;
    }
    const id = persistIfChanged();
    if (id === null) return;
    close();
    if (existing?.splitMode) openSplitDetail(id);
    else openSplitEditor(id);
  }

  function openItems() {
    Keyboard.dismiss();
    const id = persistIfChanged();
    if (id === null) return;
    close();
    openBillEditor(id);
  }

  // Not an expense after all (or not wanted): drop it from the check list.
  function skipReview() {
    if (!review) return;
    deleteSmsReview(review.id);
    showToast({
      message: 'Bank SMS skipped',
      actionLabel: 'Undo',
      onAction: () => addSmsReview(review),
    });
    close();
  }

  function confirmDelete() {
    if (!existing) return;
    Alert.alert('Delete this expense?', describeSaved(existing), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          const photoPath = getBill(existing.id)?.photoPath ?? null;
          deleteTransaction(existing.id);
          deleteBillPhoto(photoPath);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          showToast({ message: 'Expense deleted' });
          close();
        },
      },
    ]);
  }

  function pressKey(key: string) {
    Keyboard.dismiss();
    form.pressKey(key);
  }

  function pickDay() {
    const now = Date.now();
    const keys = Array.from({ length: DATE_CHOICES }, (_, index) => dayKey(now - index * MS_PER_DAY));
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'When did you spend it?', options: [...keys.map((key) => formatDayLabel(key, now)), 'Cancel'], cancelButtonIndex: keys.length },
      (index) => {
        const key = keys[index];
        if (key) form.setOccurredAt(withDay(form.occurredAt, key));
      },
    );
  }

  function createAndPickActivity(name: string | undefined) {
    if (!name?.trim()) return;
    try {
      const created = createActivity({ name, icon: 'flag', tint: nextTint(activities.length) });
      form.setActivityId(created.id);
    } catch (error: unknown) {
      Alert.alert('Cannot add activity', error instanceof ActivityNameError ? error.message : 'Try again.');
    }
  }

  function pickActivity() {
    Keyboard.dismiss();
    const options = [...activities.map((activity) => activity.name), 'No activity', 'New activity…', 'Cancel'];
    const noneIndex = activities.length;
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'Which activity is this for?', options, cancelButtonIndex: options.length - 1 },
      (index) => {
        const picked = activities[index];
        if (picked) {
          form.setActivityId(picked.id);
        } else if (index === noneIndex) {
          form.setActivityId(null);
        } else if (index === noneIndex + 1) {
          Alert.prompt('New activity', 'For example Goa Trip, Temple visit or Fitness. You can change its icon later in Settings.', createAndPickActivity);
        }
      },
    );
  }

  function pickPaymentMethod() {
    Keyboard.dismiss();
    const options = [...paymentMethods.map(shortLabel), 'Not set', 'Add a card, account or UPI…', 'Cancel'];
    const noneIndex = paymentMethods.length;
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'How did you pay?', options, cancelButtonIndex: options.length - 1 },
      (index) => {
        const picked = paymentMethods[index];
        if (picked) {
          form.setPaymentMethodId(picked.id);
          void Haptics.selectionAsync();
        } else if (index === noneIndex) {
          form.setPaymentMethodId(null);
        } else if (index === noneIndex + 1) {
          chooseKindToAdd();
        }
      },
    );
  }

  const datePill = (
    <Pressable accessibilityRole="button" accessibilityLabel="Change date" onPress={pickDay} style={styles.datePill}>
      <SymbolView name="calendar" size={14} tintColor={colors.textMuted} />
      <Text style={styles.dateText}>{formatDayLabel(dayKey(form.occurredAt))}</Text>
    </Pressable>
  );

  // The sheet attaches to its first scroll view, so the whole form is that
  // scroll view; the category chips scroll inside it.
  return (
    <ScrollView
      bounces={false}
      keyboardShouldPersistTaps="handled"
      contentInsetAdjustmentBehavior="never"
      style={styles.scroll}
      contentContainerStyle={[styles.container, { paddingBottom: insets.bottom + 12 }]}>
      <View style={styles.header}>
        {existing ? (
          <Pressable accessibilityRole="button" onPress={confirmDelete} hitSlop={8} style={styles.headerButton}>
            <Text style={styles.deleteText}>Delete</Text>
          </Pressable>
        ) : review ? (
          <Pressable accessibilityRole="button" accessibilityHint="Removes this SMS from the check list" onPress={skipReview} hitSlop={8} style={styles.headerButton}>
            <Text style={styles.skipText}>Skip</Text>
          </Pressable>
        ) : (
          <View style={styles.headerButton} />
        )}
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={close} hitSlop={8} style={[styles.headerButton, styles.closeButton]}>
          <SymbolView name="xmark" size={14} weight="semibold" tintColor={colors.textMuted} />
        </Pressable>
      </View>

      {isConfirm ? (
        <Text style={styles.heard} numberOfLines={review ? 4 : 2}>
          “{params.rawText}”
        </Text>
      ) : null}

      <View style={styles.amountRow} accessible accessibilityLabel={`Amount ${form.amountText || 'zero'} rupees`}>
        <Text style={styles.currency}>₹</Text>
        <Text style={[styles.amount, !form.amountText && styles.amountEmpty]} adjustsFontSizeToFit numberOfLines={1}>
          {formatAmountInput(form.amountText)}
        </Text>
      </View>

      <View style={styles.metaRow}>
        <TextInput
          value={form.note}
          onChangeText={form.setNote}
          placeholder="Add a note"
          placeholderTextColor={colors.textMuted}
          style={styles.noteInput}
          returnKeyType="done"
          maxLength={60}
          accessibilityLabel="Note"
        />
      </View>

      <View style={styles.pillRow}>
        {datePill}
        {activitiesOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={activityName ? `Activity: ${activityName}. Change activity` : 'Add to an activity'}
            onPress={pickActivity}
            style={[styles.datePill, styles.activityPill, activityName !== null && styles.activityPillSelected]}>
            <SymbolView name={activityName ? 'flag.fill' : 'flag'} size={14} tintColor={activityName ? colors.accent : colors.textMuted} />
            <Text style={[styles.dateText, !activityName && styles.activityPlaceholder]} numberOfLines={1}>
              {activityName ?? 'Activity'}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={paymentMethod ? `Paid with ${paymentMethod.label}. Change` : 'How did you pay?'}
          onPress={pickPaymentMethod}
          style={[styles.datePill, styles.activityPill, paymentMethod !== null && styles.activityPillSelected]}>
          {paymentMethod ? (
            <PaymentIcon kind={paymentMethod.kind} tint={paymentMethod.tint} size={20} />
          ) : (
            <SymbolView name="creditcard" size={14} tintColor={colors.textMuted} />
          )}
          <Text style={[styles.dateText, styles.pillText, !paymentMethod && styles.activityPlaceholder]} numberOfLines={1}>
            {paymentMethod ? pillLabel(paymentMethod) : 'Paid with'}
          </Text>
        </Pressable>
        {splitOn ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              existing?.splitMode && existing.mySharePaise !== null
                ? `Split, your share ${formatINR(existing.mySharePaise)}. Open the split`
                : existing
                  ? 'Split this expense'
                  : 'Save and split this expense'
            }
            onPress={split}
            hitSlop={4}
            style={[styles.datePill, styles.splitPill, existing?.splitMode != null && styles.splitPillSelected]}>
            <SymbolView name={existing?.splitMode ? 'person.2.fill' : 'person.2'} size={16} tintColor={existing?.splitMode ? colors.accent : colors.textMuted} />
          </Pressable>
        ) : null}
        {existing && billItemCount === 0 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add the items on the bill"
            onPress={openItems}
            hitSlop={4}
            style={[styles.datePill, styles.splitPill]}>
            <SymbolView name="list.bullet.rectangle.portrait" size={16} tintColor={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.chips}>
        <CategoryChips categories={orderedCategories} selectedId={form.categoryId} onSelect={form.setCategoryId} />
      </View>

      {billItemCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityHint="The total comes from the items. Opens the bill"
          onPress={openItems}
          style={({ pressed }) => [styles.billButton, pressed && styles.billButtonPressed]}>
          <SymbolView name="list.bullet.rectangle.portrait" size={18} tintColor={colors.accent} />
          <Text style={styles.billButtonText}>{billItemCount === 1 ? '1 item' : `${billItemCount} items`}</Text>
          <Text style={styles.billButtonAction}>Edit bill</Text>
          <SymbolView name="chevron.right" size={12} weight="semibold" tintColor={colors.accent} />
        </Pressable>
      ) : (
        <View style={styles.keypad}>
          <Keypad onKey={pressKey} />
        </View>
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !form.canSave }}
        disabled={!form.canSave}
        onPress={save}
        style={[styles.saveButton, !form.canSave && styles.saveButtonDisabled]}>
        <Text style={styles.saveText}>
          {form.categoryId === null && form.amountPaise !== null ? 'Pick a category' : existing ? 'Save changes' : 'Save'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}
