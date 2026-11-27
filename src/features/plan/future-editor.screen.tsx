import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { listActivities } from '@/db/activities.repo';
import { listCategories } from '@/db/categories.repo';
import {
  createFutureExpense,
  deleteFutureExpense,
  getFutureExpense,
  MAX_PLAN_NAME_LENGTH,
  PlanInputError,
  setFutureDone,
  updateFutureExpense,
  type FutureInput,
} from '@/db/plan.repo';
import { CATEGORY_TINTS, type CategoryTint } from '@/db/types';
import { Feature } from '@/features/flags/feature-flags';
import { useFeature } from '@/features/flags/use-feature.hook';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { HeaderButton } from '@/shared/components/header-button.component';
import { PLAN_SYMBOLS } from '@/shared/constants/category-icons';
import { colors, tintColors } from '@/shared/styles/tokens';
import { dayKey, fromDayKey } from '@/shared/utils/date';
import { formatINR, paiseToInputText, parseAmountInput } from '@/shared/utils/money';

import { ActionButton, AmountField, Chips, DateRow, Group, Hint, SectionLabel, TextRow, type ChipOption } from './plan-form.component';
import { styles } from './plan-form.styles';
import { monthYear } from './plan-format';
import { replanReserve, reserveFor, reserveMonthsLeft } from './plan-math';
import { syncPlanReminders } from './plan-reminders';
import { currentPeriod } from './plan.service';

interface EditorParams {
  [key: string]: string | undefined;
  id?: string;
  name?: string;
  icon?: string;
  tint?: string;
  category?: string;
}

const DEFAULT_MONTHS_AHEAD = 3;

function toTint(value: string | undefined): CategoryTint {
  return CATEGORY_TINTS.find((tint) => tint === value) ?? 'teal';
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/insights?view=plan');
}

export function FutureEditorScreen() {
  const params = useLocalSearchParams<EditorParams>();
  const activitiesOn = useFeature(Feature.Activities);
  const [existing] = useState(() => (params.id ? getFutureExpense(params.id) : null));
  const [now] = useState(() => Date.now());
  const todayKey = dayKey(now);
  const [categories] = useState(() => listCategories());
  const [activities] = useState(() => listActivities());
  const [name, setName] = useState(existing?.name ?? params.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? params.icon ?? 'airplane');
  const [tint, setTint] = useState<CategoryTint>(existing?.tint ?? toTint(params.tint));
  const [amountText, setAmountText] = useState(existing ? paiseToInputText(existing.amountPaise) : '');
  const [dueOn, setDueOn] = useState(existing?.dueOn ?? dayKey(new Date(fromDayKey(todayKey).getFullYear(), fromDayKey(todayKey).getMonth() + DEFAULT_MONTHS_AHEAD, 1).getTime()));
  const [categoryId, setCategoryId] = useState(
    existing?.categoryId ?? (categories.find((category) => category.name === params.category) ?? categories.find((category) => category.name === 'Other') ?? categories[0]).id,
  );
  const [activityId, setActivityId] = useState<string | null>(existing?.activityId ?? null);
  const [note, setNote] = useState(existing?.note ?? '');

  const amountPaise = parseAmountInput(amountText);
  const dateValid = dueOn >= todayKey || (existing !== null && dueOn === existing.dueOn);
  const canSave = name.trim().length > 0 && amountPaise !== null && dateValid;

  // The saving plan this edit gives, from the current plan month.
  const { period, salaryDay } = currentPeriod(now);
  const changedPlan = !existing || existing.amountPaise !== amountPaise || existing.dueOn !== dueOn;
  const reservePlan = existing && !changedPlan ? existing : existing ? { ...existing, ...replanReserve(existing, period, salaryDay) } : { reserveFrom: period.start, reservedBeforePaise: 0 };
  const preview = amountPaise !== null ? { amountPaise, dueOn, doneOn: null, reserveFrom: reservePlan.reserveFrom, reservedBeforePaise: reservePlan.reservedBeforePaise } : null;
  const part = preview ? reserveFor(preview, period, salaryDay) : 0;
  const months = preview ? reserveMonthsLeft(preview, period, salaryDay) : 0;

  function save() {
    if (!canSave || amountPaise === null) return;
    const input: FutureInput = { name, icon, tint, amountPaise, dueOn, categoryId, activityId, note };
    const plan = { reserveFrom: reservePlan.reserveFrom, reservedBeforePaise: reservePlan.reservedBeforePaise };
    try {
      if (existing) updateFutureExpense(existing.id, input, plan);
      else createFutureExpense(input, plan);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      void syncPlanReminders();
      close();
    } catch (error: unknown) {
      Alert.alert('Cannot save', error instanceof PlanInputError ? error.message : 'It could not be saved.');
    }
  }

  function toggleDone() {
    if (!existing) return;
    setFutureDone(existing.id, existing.doneOn ? null : todayKey);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    void syncPlanReminders();
    close();
  }

  function confirmDelete() {
    if (!existing) return;
    Alert.alert(`Delete ${existing.name}?`, 'The money set aside for it is free again. Its expenses stay in History.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteFutureExpense(existing.id);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          void syncPlanReminders();
          router.dismissTo('/insights?view=plan');
        },
      },
    ]);
  }

  const categoryOptions: ChipOption<string>[] = categories.map((category) => ({ value: category.id, label: category.name }));
  const activityOptions: ChipOption<string | null>[] = [{ value: null, label: 'None' }, ...activities.map((activity) => ({ value: activity.id, label: activity.name }))];

  let planText = 'Enter the amount to see your plan.';
  if (preview && months > 0) {
    planText = months === 1 ? 'Set aside all of it this month.' : `This month and every month until ${monthYear(dueOn)}: ${months} parts.`;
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
          title: existing ? 'Edit future expense' : 'Future expense',
          headerLeft: () => <HeaderButton label="Cancel" onPress={close} />,
          headerRight: () => <HeaderButton label="Save" onPress={save} disabled={!canSave} />,
        }}
      />

      <View style={styles.preview}>
        <CategoryIcon icon={icon} tint={tint} />
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Name, e.g. Goa Trip"
          placeholderTextColor={colors.textMuted}
          style={styles.nameInput}
          maxLength={MAX_PLAN_NAME_LENGTH}
          autoFocus={!existing && !params.name}
          accessibilityLabel="Name"
        />
      </View>

      <AmountField label="HOW MUCH" value={amountText} onChange={setAmountText} autoFocus={!existing && Boolean(params.name)} />
      <Group>
        <DateRow first label="When" value={dueOn} onChange={setDueOn} />
      </Group>
      {!dateValid ? <Hint tone="error">Pick today or a later date.</Hint> : null}

      <Animated.View key={`${part}-${months}`} entering={FadeIn.duration(200)} style={styles.planCard}>
        <SymbolView name="calendar.badge.plus" size={24} tintColor={colors.accent} />
        <View style={styles.planText}>
          <Text style={styles.planTitle}>{preview && part > 0 ? `${formatINR(part)} a month` : '—'}</Text>
          <Text style={styles.planHint}>{planText}</Text>
        </View>
      </Animated.View>
      <Hint>Kharcha takes this out of your free-to-spend each month, so the money is there on the day.</Hint>

      {activitiesOn && activities.length > 0 ? (
        <>
          <SectionLabel>LINK AN ACTIVITY</SectionLabel>
          <Chips label="Activity" options={activityOptions} selected={activityId} onSelect={setActivityId} />
          <Hint>Expenses in this activity count as spent on it, not as extra spending.</Hint>
        </>
      ) : null}

      <SectionLabel>CATEGORY WHEN YOU PAY</SectionLabel>
      <Chips label="Category" options={categoryOptions} selected={categoryId} onSelect={setCategoryId} />

      <SectionLabel>ICON</SectionLabel>
      <View style={styles.icons}>
        {PLAN_SYMBOLS.map((symbol) => {
          const selected = symbol === icon;
          return (
            <Pressable
              key={symbol}
              accessibilityRole="radio"
              accessibilityLabel={symbol.replace(/\./g, ' ')}
              accessibilityState={{ selected }}
              onPress={() => setIcon(symbol)}
              style={[styles.iconCell, selected && { backgroundColor: tintColors[tint].background, borderColor: tintColors[tint].foreground }]}>
              <SymbolView name={symbol} size={19} tintColor={selected ? tintColors[tint].foreground : colors.textMuted} />
            </Pressable>
          );
        })}
      </View>
      <View style={styles.tints}>
        {CATEGORY_TINTS.map((value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityLabel={value}
            accessibilityState={{ selected: value === tint }}
            onPress={() => setTint(value)}
            style={[styles.tint, { backgroundColor: tintColors[value].foreground }, value === tint && styles.tintSelected]}>
            {value === tint ? <SymbolView name="checkmark" size={13} weight="bold" tintColor={colors.onAccent} /> : null}
          </Pressable>
        ))}
      </View>

      <Group>
        <TextRow first label="Note" value={note} onChange={setNote} placeholder="Optional" maxLength={200} />
      </Group>

      {existing ? (
        <View style={styles.actions}>
          <ActionButton label={existing.doneOn ? 'Open again' : 'Mark as done'} onPress={toggleDone} />
          <ActionButton label="Delete" onPress={confirmDelete} tone="danger" />
        </View>
      ) : null}
      {existing && dueOn < todayKey ? <Hint>The date has passed. Mark it as done to stop setting money aside.</Hint> : null}
    </ScrollView>
  );
}
