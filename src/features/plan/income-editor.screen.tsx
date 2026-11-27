import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { deleteIncome, getIncome, MAX_PLAN_NAME_LENGTH, PlanInputError, saveIncome } from '@/db/plan.repo';
import { IncomeRepeat } from '@/db/types';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { HeaderButton } from '@/shared/components/header-button.component';
import { colors } from '@/shared/styles/tokens';
import { dayKey, fromDayKey } from '@/shared/utils/date';
import { paiseToInputText, parseAmountInput } from '@/shared/utils/money';

import { styles as income } from './income-editor.styles';
import { ActionButton, AmountField, Chips, DateRow, Group, Hint, SectionLabel, SwitchRow } from './plan-form.component';
import { styles } from './plan-form.styles';
import { ordinal } from './plan-format';
import { syncPlanReminders } from './plan-reminders';

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/insights?view=plan');
}

export function IncomeEditorScreen() {
  const params = useLocalSearchParams<{ id?: string; salary?: string }>();
  const [existing] = useState(() => (params.id ? getIncome(params.id) : null));
  const [todayKey] = useState(() => dayKey(Date.now()));
  const asSalary = params.salary === '1';
  const [name, setName] = useState(existing?.name ?? (asSalary ? 'Salary' : ''));
  const [amountText, setAmountText] = useState(existing ? paiseToInputText(existing.amountPaise) : '');
  const [repeat, setRepeat] = useState(existing?.repeat ?? IncomeRepeat.Monthly);
  const [day, setDay] = useState(existing?.day ?? fromDayKey(todayKey).getDate());
  const [onDate, setOnDate] = useState(existing?.onDate ?? todayKey);
  const [isSalary, setIsSalary] = useState(existing?.isSalary ?? asSalary);

  const amountPaise = parseAmountInput(amountText);
  const canSave = name.trim().length > 0 && amountPaise !== null;
  const monthly = repeat === IncomeRepeat.Monthly;

  function save() {
    if (!canSave || amountPaise === null) return;
    try {
      saveIncome({ name, amountPaise, repeat, day: monthly ? day : null, onDate: monthly ? null : onDate, isSalary: monthly && isSalary }, existing?.id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void syncPlanReminders();
      close();
    } catch (error: unknown) {
      Alert.alert('Cannot save', error instanceof PlanInputError ? error.message : 'The income could not be saved.');
    }
  }

  function confirmDelete() {
    if (!existing) return;
    Alert.alert(`Delete ${existing.name}?`, existing.isSalary ? 'Your plan month goes back to the calendar month.' : 'You cannot undo this.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteIncome(existing.id);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          close();
        },
      },
    ]);
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={styles.content}>
      <Stack.Screen
        options={{
          title: existing ? 'Edit income' : asSalary ? 'Your salary' : 'Income',
          headerLeft: () => <HeaderButton label="Cancel" onPress={close} />,
          headerRight: () => <HeaderButton label="Save" onPress={save} disabled={!canSave} />,
        }}
      />

      <View style={styles.preview}>
        <CategoryIcon icon={isSalary ? 'banknote' : 'sparkles'} tint="green" />
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Name, e.g. Salary, Rent received"
          placeholderTextColor={colors.textMuted}
          style={styles.nameInput}
          maxLength={MAX_PLAN_NAME_LENGTH}
          accessibilityLabel="Name"
        />
      </View>

      <AmountField label={monthly ? 'IN HAND EACH MONTH' : 'AMOUNT'} value={amountText} onChange={setAmountText} autoFocus={!existing} />
      {monthly ? <Hint>What reaches your account, after tax and deductions.</Hint> : null}

      <SectionLabel>WHEN</SectionLabel>
      <Chips
        label="Repeats"
        options={[
          { value: IncomeRepeat.Monthly, label: 'Every month' },
          { value: IncomeRepeat.Once, label: 'Once' },
        ]}
        selected={repeat}
        onSelect={setRepeat}
        wrap
      />

      {monthly ? (
        <>
          <View style={income.days}>
            {DAYS.map((value) => {
              const selected = value === day;
              return (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  accessibilityLabel={`Day ${value}`}
                  accessibilityState={{ selected }}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setDay(value);
                  }}
                  style={[income.day, selected && income.daySelected]}>
                  <Text style={[income.dayText, selected && income.dayTextSelected]}>{value}</Text>
                </Pressable>
              );
            })}
          </View>
          <Hint>{`Comes on the ${ordinal(day)}${day > 28 ? ' (the last day in shorter months)' : ''}.`}</Hint>
          <Group>
            <SwitchRow
              first
              label="This is my salary"
              hint={`Your plan month runs from the ${ordinal(day)} to the day before the next one.`}
              value={isSalary}
              onChange={setIsSalary}
            />
          </Group>
        </>
      ) : (
        <Group>
          <DateRow first label="On" value={onDate} onChange={setOnDate} />
        </Group>
      )}
      {!monthly ? <Hint>A bonus, a refund you expect, money a friend will return.</Hint> : null}

      {existing ? (
        <View style={styles.actions}>
          <ActionButton label="Delete income" onPress={confirmDelete} tone="danger" />
        </View>
      ) : null}
    </ScrollView>
  );
}
