import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { splitCustom, splitEqually, SplitError, type SplitAmounts } from '@/db/split-math';
import { getSplitShares, listRecentPeople, saveSplit } from '@/db/splits.repo';
import { getTransaction } from '@/db/transactions.repo';
import { SplitMode, type Person } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { HeaderButton } from '@/shared/components/header-button.component';
import { enter, exit, fadeIn, layout } from '@/shared/motion/motion';
import { colors } from '@/shared/styles/tokens';
import { showToast } from '@/shared/toast/toast.store';
import { formatShortDate } from '@/shared/utils/date';
import { formatINR, paiseToInputText, parseAmountInput } from '@/shared/utils/money';

import { PersonAvatar } from './person-avatar.component';
import { addPersonByName, pickPersonFromContacts } from './pick-person';
import { common } from './split-common.styles';
import { styles } from './split-editor.styles';
import { firstName, joinNames } from './split-format';
import { openSplitDetail } from './split-navigation';

const RECENT_PEOPLE = 12;

interface EditorParams {
  [key: string]: string | undefined;
  transactionId?: string;
}

interface Chosen {
  id: string;
  name: string;
  amountText: string; // custom mode only
}

type Outcome = { ok: true; amounts: SplitAmounts } | { ok: false; message: string };

// Keypad-style text: digits and one dot, at most two decimals.
function cleanAmount(text: string): string {
  const cleaned = text.replace(/[^\d.]/g, '');
  const [integer, ...rest] = cleaned.split('.');
  if (rest.length === 0) return integer.slice(0, 7);
  return `${integer.slice(0, 7)}.${rest.join('').slice(0, 2)}`;
}

function compute(totalPaise: number, mode: SplitMode, includeMe: boolean, people: Chosen[]): Outcome {
  if (people.length === 0) return { ok: false, message: 'Add the people you shared this with.' };
  try {
    if (mode === SplitMode.Equal) return { ok: true, amounts: splitEqually(totalPaise, people.length, includeMe) };
    const shares = people.map((person) => parseAmountInput(person.amountText));
    if (shares.some((share) => share === null)) return { ok: false, message: 'Enter an amount for each person.' };
    return { ok: true, amounts: splitCustom(totalPaise, shares as number[]) };
  } catch (error: unknown) {
    return { ok: false, message: error instanceof SplitError ? error.message : 'Check the amounts.' };
  }
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/split');
}

export function SplitEditorScreen() {
  const { transactionId = '' } = useLocalSearchParams<EditorParams>();
  const [expense] = useState(() => getTransaction(transactionId));
  const [wasSplit] = useState(() => expense?.splitMode != null);
  const [mode, setMode] = useState<SplitMode>(expense?.splitMode ?? SplitMode.Equal);
  const [includeMe, setIncludeMe] = useState(expense?.mySharePaise == null || expense.mySharePaise > 0);
  const [people, setPeople] = useState<Chosen[]>(() =>
    getSplitShares(transactionId).map((share) => ({ id: share.personId, name: share.personName, amountText: paiseToInputText(share.sharePaise) })),
  );
  const recent = useDbQuery(() => listRecentPeople(RECENT_PEOPLE), 'split-recent-people');
  // The header reads the newest save through this ref. A new header on each
  // render (each letter typed) makes iOS drop letters from the field in use.
  const saveRef = useRef(() => {});

  const outcome = compute(expense?.amountPaise ?? 0, mode, includeMe, people);
  const chosenIds = new Set(people.map((person) => person.id));
  const suggestions = recent.filter((person) => !chosenIds.has(person.id));

  function addPerson(person: Person | null) {
    if (!person) return;
    void Haptics.selectionAsync();
    setPeople((current) => (current.some((item) => item.id === person.id) ? current : [...current, { id: person.id, name: person.name, amountText: '' }]));
  }

  function removePerson(id: string) {
    void Haptics.selectionAsync();
    setPeople((current) => current.filter((person) => person.id !== id));
  }

  async function addFromContacts() {
    try {
      addPerson(await pickPersonFromContacts());
    } catch (error: unknown) {
      console.warn('[split] contact picker failed', error);
      Alert.alert('Contacts did not open', 'Add the person by name instead.');
    }
  }

  function addByName() {
    Alert.prompt('Add a person', 'Their name, as you want it on the message.', (name) => addPerson(addPersonByName(name ?? '')));
  }

  function changeMode(next: SplitMode) {
    if (next === mode) return;
    void Haptics.selectionAsync();
    // Custom starts from the equal amounts, so the user only changes some.
    if (next === SplitMode.Custom && outcome.ok) {
      const shares = outcome.amounts.sharesPaise;
      setPeople((current) => current.map((person, index) => ({ ...person, amountText: person.amountText || paiseToInputText(shares[index] ?? 0) })));
    }
    setMode(next);
  }

  function setAmount(id: string, text: string) {
    setPeople((current) => current.map((person) => (person.id === id ? { ...person, amountText: cleanAmount(text) } : person)));
  }

  function save() {
    if (!outcome.ok || !expense) return;
    // The expense can be gone: Undo on the "Saved" toast deletes it.
    if (!getTransaction(expense.id)) {
      showToast({ message: 'This expense was deleted, so it cannot be split.' });
      close();
      return;
    }
    const shares = outcome.amounts.sharesPaise;
    try {
      saveSplit(expense.id, { mode, includeMe, people: people.map((person, index) => ({ personId: person.id, sharePaise: shares[index] })) });
    } catch (error: unknown) {
      Alert.alert('Could not save the split', error instanceof SplitError ? error.message : 'Try again.');
      return;
    }
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({ message: `Split ${formatINR(expense.amountPaise)} with ${joinNames(people.map((person) => firstName(person.name)))}` });
    close();
    // A new split goes on to its page, where the shares are sent.
    if (!wasSplit) openSplitDetail(expense.id);
  }

  useEffect(() => {
    saveRef.current = save;
  });

  if (!expense) {
    return (
      <View style={[common.screen, styles.missing]}>
        <Stack.Screen options={{ title: 'Split' }} />
        <Text style={common.rowMeta}>This expense was deleted.</Text>
      </View>
    );
  }

  const title = expense.note || expense.categoryName;
  const mine = outcome.ok ? outcome.amounts.mySharePaise : null;
  const status = !outcome.ok
    ? outcome.message
    : mode === SplitMode.Equal
      ? `${people.length + (includeMe ? 1 : 0)} people · ${includeMe ? `you pay ${formatINR(mine ?? 0)}` : 'you pay nothing'}`
      : `${formatINR(mine ?? 0)} is left for you`;

  return (
    <ScrollView
      style={common.screen}
      contentContainerStyle={[common.content, styles.content]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      automaticallyAdjustKeyboardInsets>
      <Stack.Screen
        options={{
          title: wasSplit ? 'Edit split' : 'Split expense',
          headerLeft: () => <HeaderButton label="Cancel" onPress={close} />,
          headerRight: () => <HeaderButton label="Save" onPress={() => saveRef.current()} disabled={!outcome.ok} />,
        }}
      />

      <View style={common.expense}>
        <CategoryIcon icon={expense.categoryIcon} tint={expense.categoryTint} />
        <View style={common.rowText}>
          <Text style={common.rowTitle} numberOfLines={1}>
            {title}
          </Text>
          <Text style={common.rowMeta}>{formatShortDate(expense.occurredAt)}</Text>
        </View>
        <Text style={common.expenseAmount}>{formatINR(expense.amountPaise)}</Text>
      </View>

      <View style={styles.segment} accessibilityRole="tablist">
        <Animated.View layout={layout()} style={[styles.segmentThumb, mode === SplitMode.Custom ? styles.thumbRight : styles.thumbLeft]} />
        {[SplitMode.Equal, SplitMode.Custom].map((option) => (
          <Pressable
            key={option}
            accessibilityRole="tab"
            accessibilityState={{ selected: mode === option }}
            onPress={() => changeMode(option)}
            style={styles.segmentOption}>
            <Text style={[styles.segmentText, mode === option && styles.segmentTextSelected]}>{option === SplitMode.Equal ? 'Equally' : 'By amount'}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={common.sectionTitle}>WITH</Text>
      <View style={common.group}>
        {people.map((person, index) => (
          <Animated.View key={person.id} entering={enter()} exiting={exit()} layout={layout()}>
            <View style={common.row}>
              {index > 0 ? <View style={common.divider} /> : null}
              <PersonAvatar id={person.id} name={person.name} />
              <Text style={[common.rowTitle, styles.name]} numberOfLines={1}>
                {person.name}
              </Text>
              {mode === SplitMode.Equal ? (
                <Animated.Text key={`${outcome.ok ? outcome.amounts.sharesPaise[index] : 0}`} entering={fadeIn()} style={common.rowAmount}>
                  {outcome.ok ? formatINR(outcome.amounts.sharesPaise[index]) : '—'}
                </Animated.Text>
              ) : (
                <View style={styles.amountField}>
                  <Text style={styles.rupee}>₹</Text>
                  <TextInput
                    value={person.amountText}
                    onChangeText={(text) => setAmount(person.id, text)}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="decimal-pad"
                    style={styles.amountInput}
                    accessibilityLabel={`Amount for ${person.name}`}
                    selectTextOnFocus
                  />
                </View>
              )}
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${person.name}`} onPress={() => removePerson(person.id)} hitSlop={8}>
                <SymbolView name="xmark.circle.fill" size={20} tintColor={colors.textMuted} />
              </Pressable>
            </View>
          </Animated.View>
        ))}

        <Animated.View layout={layout()} style={common.row}>
          {people.length > 0 ? <View style={common.divider} /> : null}
          <View style={styles.meAvatar}>
            <Text style={styles.meText}>ME</Text>
          </View>
          <View style={[common.rowText, styles.name]}>
            <Text style={common.rowTitle}>You</Text>
            <Text style={common.rowMeta}>{mode === SplitMode.Equal ? (includeMe ? 'Your share counts as your spend' : 'You paid for them') : 'What is left is yours'}</Text>
          </View>
          {mode === SplitMode.Equal ? (
            <Switch style={{ alignSelf: 'center' }} value={includeMe} onValueChange={setIncludeMe} trackColor={{ true: colors.accent }} accessibilityLabel="Include me in the split" />
          ) : (
            <Text style={[common.rowAmount, !outcome.ok && common.mutedAmount]}>{mine !== null ? formatINR(mine) : '—'}</Text>
          )}
        </Animated.View>
      </View>

      <Animated.View layout={layout()} style={styles.addRow}>
        <Pressable accessibilityRole="button" onPress={addFromContacts} style={({ pressed }) => [styles.addChip, styles.addChipPrimary, pressed && styles.chipPressed]}>
          <SymbolView name="person.crop.circle.badge.plus" size={16} tintColor={colors.onAccent} />
          <Text style={styles.addChipPrimaryText}>Contacts</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={addByName} style={({ pressed }) => [styles.addChip, pressed && styles.chipPressed]}>
          <SymbolView name="character.cursor.ibeam" size={15} tintColor={colors.accent} />
          <Text style={styles.addChipText}>Type a name</Text>
        </Pressable>
      </Animated.View>

      {suggestions.length > 0 ? (
        <>
          <Text style={common.sectionTitle}>RECENT</Text>
          <View style={styles.suggestions}>
            {suggestions.map((person) => (
              <Animated.View key={person.id} entering={fadeIn()} exiting={exit()} layout={layout()}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Add ${person.name}`}
                  onPress={() => addPerson(person)}
                  style={({ pressed }) => [styles.personChip, pressed && styles.chipPressed]}>
                  <PersonAvatar id={person.id} name={person.name} size={26} />
                  <Text style={styles.personChipText} numberOfLines={1}>
                    {firstName(person.name)}
                  </Text>
                </Pressable>
              </Animated.View>
            ))}
          </View>
        </>
      ) : null}

      <Animated.View layout={layout()} style={styles.status}>
        <SymbolView
          name={outcome.ok ? 'checkmark.circle.fill' : 'info.circle'}
          size={16}
          tintColor={outcome.ok ? colors.accent : people.length > 0 ? colors.danger : colors.textMuted}
        />
        <Text style={[styles.statusText, !outcome.ok && people.length > 0 && styles.statusTextError]}>{status}</Text>
      </Animated.View>

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: !outcome.ok }}
        disabled={!outcome.ok}
        onPress={save}
        style={({ pressed }) => [common.primaryButton, styles.saveButton, !outcome.ok && common.disabled, pressed && styles.chipPressed]}>
        <Text style={common.primaryText}>{wasSplit ? 'Save split' : people.length > 0 ? `Split with ${people.length === 1 ? firstName(people[0].name) : `${people.length} people`}` : 'Split'}</Text>
      </Pressable>
    </ScrollView>
  );
}
