import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';

import {
  ActivityNameError,
  createActivity,
  deleteActivity,
  getActivitySummary,
  getOngoingActivity,
  MAX_ACTIVITY_NAME_LENGTH,
  setActivityDone,
  setOngoingActivity,
  updateActivity,
} from '@/db/activities.repo';
import { CATEGORY_TINTS, type CategoryTint } from '@/db/types';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { HeaderButton } from '@/shared/components/header-button.component';
import { ACTIVITY_SYMBOLS } from '@/shared/constants/category-icons';
import { colors, tintColors } from '@/shared/styles/tokens';
import { paiseToInputText, parseAmountInput } from '@/shared/utils/money';

import { styles } from './activity-editor.styles';

const DEFAULT_ICON = 'flag';

interface EditorParams {
  [key: string]: string | undefined;
  id?: string;
  name?: string; // a template from the empty Activities tab
  icon?: string;
  tint?: string;
  description?: string;
}

function toTint(value: string | undefined): CategoryTint {
  return CATEGORY_TINTS.find((tint) => tint === value) ?? 'blue';
}

// Opened by a link, the editor can be the only screen; then go to the tab.
function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/activities');
}

export function ActivityEditorScreen() {
  const params = useLocalSearchParams<EditorParams>();
  const [existing] = useState(() => (params.id ? getActivitySummary(params.id) : null));
  const [name, setName] = useState(existing?.name ?? params.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? params.icon ?? DEFAULT_ICON);
  const [tint, setTint] = useState<CategoryTint>(existing?.tint ?? toTint(params.tint));
  const [description, setDescription] = useState(existing?.description ?? params.description ?? '');
  const [budgetText, setBudgetText] = useState(existing?.budgetPaise ? paiseToInputText(existing.budgetPaise) : '');
  const [wasOngoing] = useState(() => existing !== null && getOngoingActivity()?.activity.id === existing.id);
  const [ongoing, setOngoing] = useState(wasOngoing);

  const budgetPaise = budgetText ? parseAmountInput(budgetText) : null;
  const budgetValid = !budgetText || budgetPaise !== null;
  const canSave = name.trim().length > 0 && budgetValid;
  const isDone = existing?.done ?? false;

  function save() {
    if (!canSave) return;
    const input = { name, icon, tint, description, budgetPaise };
    try {
      let id = existing?.id;
      if (existing) updateActivity(existing.id, input);
      else id = createActivity(input).id;
      if (id && ongoing !== wasOngoing) setOngoingActivity(ongoing ? id : null);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      close();
    } catch (error: unknown) {
      const message = error instanceof ActivityNameError ? error.message : 'The activity could not be saved.';
      Alert.alert('Cannot save', message);
    }
  }

  function toggleDone() {
    if (!existing) return;
    setActivityDone(existing.id, !isDone);
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    close();
  }

  function confirmDelete() {
    if (!existing) return;
    const expenses = existing.count === 1 ? 'Its 1 expense stays' : `Its ${existing.count} expenses stay`;
    Alert.alert(`Delete ${existing.name}?`, `${expenses}, without an activity. You cannot undo this.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteActivity(existing.id);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          close();
        },
      },
    ]);
  }

  function CancelButton() {
    return <HeaderButton label="Cancel" onPress={close} />;
  }

  function SaveButton() {
    return <HeaderButton label="Save" onPress={save} disabled={!canSave} />;
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      style={styles.scroll}
      contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: existing ? 'Edit activity' : 'New activity', headerLeft: CancelButton, headerRight: SaveButton }} />

      <View style={styles.preview}>
        <CategoryIcon icon={icon} tint={tint} />
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Name, e.g. Goa Trip"
          placeholderTextColor={colors.textMuted}
          style={styles.nameInput}
          maxLength={MAX_ACTIVITY_NAME_LENGTH}
          autoFocus={!existing}
          accessibilityLabel="Activity name"
        />
      </View>

      {!isDone ? (
        <View style={styles.field}>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchLabel}>Add new expenses here</Text>
              <Text style={styles.switchHint}>Every expense you add joins this activity until you turn this off. Good for a trip.</Text>
            </View>
            <Switch style={{ alignSelf: 'center' }} value={ongoing} onValueChange={setOngoing} trackColor={{ true: colors.accent }} accessibilityLabel="Add new expenses here" />
          </View>
        </View>
      ) : null}

      <Text style={styles.label}>BUDGET (OPTIONAL)</Text>
      <View style={[styles.field, styles.budgetField]}>
        <Text style={styles.currency}>₹</Text>
        <TextInput
          value={budgetText}
          onChangeText={(text) => setBudgetText(text.replace(/[^\d.]/g, ''))}
          placeholder="No budget"
          placeholderTextColor={colors.textMuted}
          style={styles.budgetInput}
          keyboardType="decimal-pad"
          maxLength={10}
          accessibilityLabel="Budget in rupees"
        />
      </View>
      {!budgetValid ? <Text style={styles.error}>Enter an amount up to ₹99,99,999.</Text> : null}

      <Text style={styles.label}>COLOUR</Text>
      <View style={styles.tints}>
        {CATEGORY_TINTS.map((value) => (
          <Pressable
            key={value}
            accessibilityRole="radio"
            accessibilityLabel={value}
            accessibilityState={{ selected: value === tint }}
            onPress={() => setTint(value)}
            style={[styles.tint, { backgroundColor: tintColors[value].foreground }, value === tint && styles.tintSelected]}>
            {value === tint ? <SymbolView name="checkmark" size={14} weight="bold" tintColor={colors.onAccent} /> : null}
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>ICON</Text>
      <View style={styles.icons}>
        {ACTIVITY_SYMBOLS.map((symbol) => {
          const selected = symbol === icon;
          return (
            <Pressable
              key={symbol}
              accessibilityRole="radio"
              accessibilityLabel={symbol.replace(/\./g, ' ')}
              accessibilityState={{ selected }}
              onPress={() => setIcon(symbol)}
              style={[styles.iconCell, selected && { backgroundColor: tintColors[tint].background, borderColor: tintColors[tint].foreground }]}>
              <SymbolView name={symbol} size={20} tintColor={selected ? tintColors[tint].foreground : colors.textMuted} />
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>HELP THE AI FIND IT</Text>
      <View style={styles.field}>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="What it is, e.g. beach holiday in Goa"
          placeholderTextColor={colors.textMuted}
          style={styles.fieldInput}
          maxLength={120}
          accessibilityLabel="Description"
        />
      </View>
      <Text style={styles.hint}>Say the name or these words with an expense, for example “dinner in Goa 900”, and the AI adds it here.</Text>

      {existing ? (
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={toggleDone} style={styles.actionButton}>
            <Text style={styles.actionText}>{isDone ? 'Open again' : 'Mark as done'}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={confirmDelete} style={styles.actionButton}>
            <Text style={styles.deleteText}>Delete activity</Text>
          </Pressable>
        </View>
      ) : null}
    </ScrollView>
  );
}
