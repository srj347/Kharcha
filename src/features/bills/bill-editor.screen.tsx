import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, Keyboard, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { addBill, saveBill } from '@/db/bills.repo';
import { listCategoriesByUse } from '@/db/categories.repo';
import { getDefaultPaymentMethodId, listPaymentMethods } from '@/db/payment-methods.repo';
import { SplitError } from '@/db/split-math';
import { listRecentPeople } from '@/db/splits.repo';
import { getTransaction } from '@/db/transactions.repo';
import { TransactionSource } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { ongoingActivityIdAt } from '@/features/activities/activity-hints';
import { CameraPermissionError } from '@/features/payments/payment-attachments';
import { PaymentIcon } from '@/features/payments/payment-card.component';
import { pillLabel, shortLabel } from '@/features/payments/payment-format';
import { common } from '@/features/split/split-common.styles';
import { openSplitDetail } from '@/features/split/split-navigation';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { HeaderButton } from '@/shared/components/header-button.component';
import { SegmentedSwitch } from '@/shared/components/segmented-switch.component';
import { colors } from '@/shared/styles/tokens';
import { showToast } from '@/shared/toast/toast.store';
import { dayKey, formatDayLabel, formatShortDate, withDay } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

import { styles } from './bill-editor.styles';
import { BillItems } from './bill-items.component';
import { BillStep } from './bill-navigation';
import { BillPeople } from './bill-people.component';
import { BillPhoto } from './bill-photo.component';
import { pickBillPhoto, storeBillPhoto, type PhotoSource } from './bill-photos';
import { readReceipt } from './receipt-reader';
import { useBillForm } from './use-bill-form.hook';

const RECENT_PEOPLE = 12;
const USAGE_WINDOW_MS = 60 * 24 * 60 * 60 * 1000;
const DATE_CHOICES = 7;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

interface BillEditorParams {
  [key: string]: string | undefined;
  transactionId?: string;
  step?: string;
}

const STEPS = [
  { value: BillStep.Items, label: 'Items', icon: 'list.bullet' as const },
  { value: BillStep.People, label: 'Who had what', icon: 'person.2' as const },
];

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/split');
}

export function BillEditorScreen() {
  const { transactionId = '', step } = useLocalSearchParams<BillEditorParams>();
  const [expense] = useState(() => (transactionId ? getTransaction(transactionId) : null));
  const [wasSplit] = useState(() => expense?.splitMode != null);
  const form = useBillForm(expense);
  const [view, setView] = useState(step === BillStep.People ? BillStep.People : BillStep.Items);
  const recent = useDbQuery(() => listRecentPeople(RECENT_PEOPLE), 'bill-recent-people');

  // A new bill's details. An existing expense keeps its own: they change on
  // the expense sheet.
  const categories = useDbQuery(() => listCategoriesByUse(Date.now() - USAGE_WINDOW_MS), 'bill-categories');
  const paymentMethods = useDbQuery(() => listPaymentMethods(), 'bill-payment-methods');
  const [note, setNote] = useState('');
  const [categoryId, setCategoryId] = useState(() => categories[0]?.id ?? null);
  const [paymentMethodId, setPaymentMethodId] = useState(() => getDefaultPaymentMethodId());
  const [occurredAt, setOccurredAt] = useState(() => Date.now());
  const [reading, setReading] = useState(false);
  const [readCount, setReadCount] = useState<number | null>(null);
  // The header reads the newest save through this ref. A new header on each
  // render (each letter typed) makes iOS drop letters from the field in use.
  const saveRef = useRef(() => {});
  const category = categories.find((item) => item.id === categoryId) ?? null;
  const paymentMethod = paymentMethods.find((item) => item.id === paymentMethodId) ?? null;

  const { outcome } = form;
  const canSave = outcome.ok && (expense !== null || categoryId !== null);
  const title = expense ? (expense.billItemCount > 0 ? 'Edit bill' : 'Add items') : 'New bill';

  function pickDay() {
    Keyboard.dismiss();
    const now = Date.now();
    const keys = Array.from({ length: DATE_CHOICES }, (_, index) => dayKey(now - index * MS_PER_DAY));
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'When was the bill?', options: [...keys.map((key) => formatDayLabel(key, now)), 'Cancel'], cancelButtonIndex: keys.length },
      (index) => {
        const key = keys[index];
        if (key) setOccurredAt(withDay(occurredAt, key));
      },
    );
  }

  function pickCategory() {
    Keyboard.dismiss();
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'Category', options: [...categories.map((item) => item.name), 'Cancel'], cancelButtonIndex: categories.length },
      (index) => {
        const picked = categories[index];
        if (picked) setCategoryId(picked.id);
      },
    );
  }

  function pickPaymentMethod() {
    Keyboard.dismiss();
    const options = [...paymentMethods.map(shortLabel), 'Not set', 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions({ title: 'How did you pay?', options, cancelButtonIndex: options.length - 1 }, (index) => {
      const picked = paymentMethods[index];
      if (picked) setPaymentMethodId(picked.id);
      else if (index === paymentMethods.length) setPaymentMethodId(null);
    });
  }

  // A photo of the bill: kept with the bill, and read into the items. The
  // user checks what was read before saving.
  async function scan(source: PhotoSource) {
    let picked: string | null;
    try {
      picked = await pickBillPhoto(source);
    } catch (error: unknown) {
      if (error instanceof CameraPermissionError) {
        Alert.alert('Camera is off for Kharcha', 'Turn on the camera for Kharcha in Settings to take a photo.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
      console.warn('[bill] picking a photo failed', error);
      Alert.alert('Could not open the photo', 'Try again.');
      return;
    }
    if (!picked) return;
    setReading(true);
    try {
      // Read first: a photo with no items is not kept, so the scan card
      // stays for the next try.
      const scanned = await readReceipt(picked);
      if (scanned.items.length === 0) {
        Alert.alert('No items found', 'Kharcha could not find items on this photo. Type them in, or try a clearer photo.');
        return;
      }
      form.attachPhoto(await storeBillPhoto(picked));
      form.fillFromScan(scanned);
      setReadCount(scanned.items.length);
      if (!expense) {
        if (!note.trim() && scanned.merchant) setNote(scanned.merchant);
        const day = scanned.dayKey;
        if (day) setOccurredAt((current) => withDay(current, day));
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error: unknown) {
      console.warn('[bill] reading the photo failed', error);
      Alert.alert('Could not read the bill', 'Type the items in, or try again.');
    } finally {
      setReading(false);
    }
  }

  function removePhoto() {
    form.attachPhoto(null);
    setReadCount(null);
  }

  function save() {
    if (!outcome.ok) return;
    let id = expense?.id ?? '';
    try {
      if (expense) {
        // The expense can be gone: Undo on the "Saved" toast deletes it.
        if (!getTransaction(expense.id)) {
          showToast({ message: 'This expense was deleted, so its bill cannot be saved.' });
          close();
          return;
        }
        saveBill(expense.id, outcome.totalPaise, outcome.draft);
      } else {
        if (categoryId === null) return;
        id = addBill(
          {
            amountPaise: outcome.totalPaise,
            categoryId,
            activityId: ongoingActivityIdAt(occurredAt),
            paymentMethodId,
            note,
            source: TransactionSource.Manual,
            occurredAt,
          },
          outcome.draft,
        ).id;
      }
    } catch (error: unknown) {
      console.warn('[bill] save failed', error);
      Alert.alert('Could not save the bill', error instanceof SplitError ? error.message : 'Try again.');
      return;
    }
    form.markSaved();
    const count = outcome.draft.items.length;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({ message: `Saved ${formatINR(outcome.totalPaise)} bill · ${count === 1 ? '1 item' : `${count} items`}` });
    close();
    // A bill that is split for the first time goes on to its split page,
    // where the shares are sent.
    if (outcome.split.shares.length > 0 && !wasSplit) openSplitDetail(id);
  }

  useEffect(() => {
    saveRef.current = save;
  });

  if (transactionId && !expense) {
    return (
      <View style={[common.screen, styles.missing]}>
        <Stack.Screen options={{ title: 'Bill' }} />
        <Text style={common.rowMeta}>This expense was deleted.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={common.screen}
      contentContainerStyle={[common.content, styles.content]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets>
      <Stack.Screen
        options={{
          title,
          headerLeft: () => <HeaderButton label="Cancel" onPress={close} />,
          headerRight: () => <HeaderButton label="Save" onPress={() => saveRef.current()} disabled={!canSave} />,
        }}
      />

      {expense ? (
        <View style={common.expense}>
          <CategoryIcon icon={expense.categoryIcon} tint={expense.categoryTint} />
          <View style={common.rowText}>
            <Text style={common.rowTitle} numberOfLines={1}>
              {expense.note || expense.categoryName}
            </Text>
            <Text style={common.rowMeta}>{formatShortDate(expense.occurredAt)}</Text>
          </View>
          <Text style={common.expenseAmount}>{formatINR(outcome.ok ? outcome.totalPaise : expense.amountPaise)}</Text>
        </View>
      ) : (
        <View style={styles.details}>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="Where? For example Karafa"
            placeholderTextColor={colors.textMuted}
            style={styles.noteInput}
            maxLength={60}
            returnKeyType="done"
            accessibilityLabel="Place or note"
          />
          <View style={styles.pills}>
            <Pressable accessibilityRole="button" accessibilityLabel="Change date" onPress={pickDay} style={styles.pill}>
              <SymbolView name="calendar" size={14} tintColor={colors.textMuted} />
              <Text style={styles.pillText}>{formatDayLabel(dayKey(occurredAt))}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={`Category: ${category?.name ?? 'none'}. Change`} onPress={pickCategory} style={styles.pill}>
              {category ? <CategoryIcon icon={category.icon} tint={category.tint} size="small" /> : null}
              <Text style={[styles.pillText, !category && styles.pillPlaceholder]} numberOfLines={1}>
                {category?.name ?? 'Category'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={paymentMethod ? `Paid with ${paymentMethod.label}. Change` : 'How did you pay?'}
              onPress={pickPaymentMethod}
              style={styles.pill}>
              {paymentMethod ? (
                <PaymentIcon kind={paymentMethod.kind} tint={paymentMethod.tint} size={20} />
              ) : (
                <SymbolView name="creditcard" size={14} tintColor={colors.textMuted} />
              )}
              <Text style={[styles.pillText, !paymentMethod && styles.pillPlaceholder]} numberOfLines={1}>
                {paymentMethod ? pillLabel(paymentMethod) : 'Paid with'}
              </Text>
            </Pressable>
          </View>
        </View>
      )}

      <View style={styles.switchRow}>
        <SegmentedSwitch
          options={STEPS}
          value={view}
          onChange={(next) => {
            Keyboard.dismiss();
            setView(next);
          }}
          accessibilityLabel="Bill step"
        />
      </View>

      {view === BillStep.Items ? (
        <>
          <BillPhoto photoPath={form.photoPath} reading={reading} readCount={readCount} canScan={form.isEmpty} onScan={(source) => void scan(source)} onRemove={removePhoto} />
          <BillItems form={form} />
        </>
      ) : (
        <BillPeople form={form} recent={recent} />
      )}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !canSave }}
        disabled={!canSave}
        onPress={view === BillStep.Items && expense === null && form.people.length === 0 ? () => setView(BillStep.People) : save}
        style={({ pressed }) => [common.primaryButton, styles.saveButton, !canSave && common.disabled, pressed && styles.pressed]}>
        <Text style={common.primaryText}>{view === BillStep.Items && expense === null && form.people.length === 0 ? 'Next: who had what' : 'Save bill'}</Text>
      </Pressable>
    </ScrollView>
  );
}
