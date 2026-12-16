import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import { Alert, Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import type { Person } from '@/db/types';
import { PersonAvatar } from '@/features/split/person-avatar.component';
import { addPersonByName, pickPersonFromContacts } from '@/features/split/pick-person';
import { common } from '@/features/split/split-common.styles';
import { firstName } from '@/features/split/split-format';
import { exit, fadeIn, layout } from '@/shared/motion/motion';
import { colors } from '@/shared/styles/tokens';
import { formatINR, parseAmountInput } from '@/shared/utils/money';

import type { ItemRow } from './bill-form';
import { BillStatus } from './bill-items.component';
import { styles } from './bill-editor.styles';
import { EVERYONE, type BillPerson, type Brush, type useBillForm } from './use-bill-form.hook';

type Form = ReturnType<typeof useBillForm>;

function MeAvatar({ size }: { size: number }) {
  return (
    <View accessible={false} style={[styles.meAvatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.meText, { fontSize: size * 0.36 }]}>ME</Text>
    </View>
  );
}

function Face({ personId, people, size }: { personId: string | null; people: BillPerson[]; size: number }) {
  if (personId === null) return <MeAvatar size={size} />;
  return <PersonAvatar id={personId} name={people.find((person) => person.id === personId)?.name ?? '?'} size={size} />;
}

function whoHad(item: ItemRow, people: BillPerson[]): string {
  if (item.people.length === 0) return 'You';
  return item.people.map((id) => (id === null ? 'You' : firstName(people.find((person) => person.id === id)?.name ?? ''))).join(', ');
}

function isOn(item: ItemRow, brush: Brush, everyone: (string | null)[]): boolean {
  if (brush === EVERYONE) return everyone.every((id) => item.people.includes(id));
  return item.people.includes(brush) || (brush === null && item.people.length === 0);
}

interface ChipProps {
  label: string;
  selected: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  hint?: string;
  children: React.ReactNode;
}

function Chip({ label, selected, onPress, onLongPress, hint, children }: ChipProps) {
  return (
    <Animated.View entering={fadeIn()} exiting={exit()} layout={layout()}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        accessibilityHint={hint}
        onPress={onPress}
        onLongPress={onLongPress}
        style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}>
        {children}
        <Text style={[styles.chipText, selected && styles.chipTextSelected]} numberOfLines={1}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// Step 2: pick a person, then tap the items they had.
export function BillPeople({ form, recent }: { form: Form; recent: Person[] }) {
  const items = form.items.filter((item) => item.name.trim() || item.amountText);
  const everyone: (string | null)[] = [null, ...form.people.map((person) => person.id)];
  const inBill = new Set(form.people.map((person) => person.id));
  const suggestions = recent.filter((person) => !inBill.has(person.id));
  const { outcome } = form;

  function choose(brush: Brush) {
    void Haptics.selectionAsync();
    form.setBrush(brush);
  }

  function tap(key: string) {
    void Haptics.selectionAsync();
    form.tapItem(key);
  }

  function add(person: Person | null) {
    if (!person) return;
    void Haptics.selectionAsync();
    form.addPerson(person);
  }

  async function addFromContacts() {
    try {
      add(await pickPersonFromContacts());
    } catch (error: unknown) {
      console.warn('[bill] contact picker failed', error);
      Alert.alert('Contacts did not open', 'Add the person by name instead.');
    }
  }

  function addByName() {
    Alert.prompt('Add a person', 'Their name, as you want it on the message.', (name) => add(addPersonByName(name ?? '')));
  }

  function confirmRemove(person: BillPerson) {
    Alert.alert(`Take ${firstName(person.name)} off this bill?`, 'Their items go back to you.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Take off', style: 'destructive', onPress: () => form.removePerson(person.id) },
    ]);
  }

  const brushName = form.brush === EVERYONE ? 'everyone' : form.brush === null ? 'you' : firstName(form.people.find((person) => person.id === form.brush)?.name ?? '');
  const shareOf = new Map(outcome.ok ? outcome.split.shares.map((share) => [share.personId, share.sharePaise]) : []);

  return (
    <>
      <Text style={styles.hint}>Pick a person, then tap the items they had. People who share an item share its cost. Tax and charges are split equally.</Text>

      <View style={styles.chips}>
        <Chip label="You" selected={form.brush === null} onPress={() => choose(null)}>
          <MeAvatar size={26} />
        </Chip>
        {form.people.map((person) => (
          <Chip
            key={person.id}
            label={firstName(person.name)}
            selected={form.brush === person.id}
            onPress={() => choose(person.id)}
            onLongPress={() => confirmRemove(person)}
            hint="Touch and hold to take them off the bill">
            <PersonAvatar id={person.id} name={person.name} size={26} />
          </Chip>
        ))}
        {form.people.length > 0 ? (
          <Chip label="Everyone" selected={form.brush === EVERYONE} onPress={() => choose(EVERYONE)}>
            <View style={styles.chipIcon}>
              <SymbolView name="person.3.fill" size={13} tintColor={colors.accent} />
            </View>
          </Chip>
        ) : null}
      </View>

      <Animated.View layout={layout()} style={styles.addRow}>
        <Pressable accessibilityRole="button" onPress={addFromContacts} style={({ pressed }) => [styles.addChip, styles.addChipPrimary, pressed && styles.pressed]}>
          <SymbolView name="person.crop.circle.badge.plus" size={16} tintColor={colors.onAccent} />
          <Text style={styles.addChipPrimaryText}>Contacts</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={addByName} style={({ pressed }) => [styles.addChip, pressed && styles.pressed]}>
          <SymbolView name="character.cursor.ibeam" size={15} tintColor={colors.accent} />
          <Text style={styles.addChipText}>Type a name</Text>
        </Pressable>
      </Animated.View>

      {suggestions.length > 0 ? (
        <View style={styles.chips}>
          {suggestions.map((person) => (
            <Animated.View key={person.id} entering={fadeIn()} exiting={exit()} layout={layout()}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Add ${person.name}`}
                onPress={() => add(person)}
                style={({ pressed }) => [styles.chip, styles.suggestion, pressed && styles.pressed]}>
                <SymbolView name="plus" size={12} weight="semibold" tintColor={colors.textMuted} />
                <Text style={styles.chipText} numberOfLines={1}>
                  {firstName(person.name)}
                </Text>
              </Pressable>
            </Animated.View>
          ))}
        </View>
      ) : null}

      <Text style={common.sectionTitle}>TAP WHAT {brushName.toUpperCase()} HAD</Text>
      {items.length === 0 ? (
        <Text style={styles.hint}>Add the items first.</Text>
      ) : (
        <View style={common.group}>
          {items.map((item, index) => {
            const on = isOn(item, form.brush, everyone);
            const amountPaise = parseAmountInput(item.amountText);
            const faces = item.people.length > 0 ? item.people : [null];
            return (
              <Pressable
                key={item.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${item.name || 'Item'}, ${amountPaise !== null ? formatINR(amountPaise) : 'no amount'}, had by ${whoHad(item, form.people)}`}
                onPress={() => tap(item.key)}
                style={[styles.assignRow, on && styles.assignRowOn]}>
                {index > 0 ? <View style={styles.divider} /> : null}
                <View style={styles.check}>
                  <SymbolView name={on ? 'checkmark.circle.fill' : 'circle'} size={22} tintColor={on ? colors.accent : colors.textMuted} />
                </View>
                <View style={common.rowText}>
                  <Text style={common.rowTitle} numberOfLines={2}>
                    {item.quantityText && item.quantityText !== '1' ? `${item.quantityText} × ` : ''}
                    {item.name || 'Item'}
                  </Text>
                  <Text style={common.rowMeta} numberOfLines={1}>
                    {whoHad(item, form.people)}
                  </Text>
                </View>
                <View style={styles.faces}>
                  {faces.slice(0, 4).map((id, position) => (
                    <View key={id ?? 'me'} style={position > 0 ? styles.face : undefined}>
                      <Face personId={id} people={form.people} size={24} />
                    </View>
                  ))}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      <Text style={common.sectionTitle}>SHARES</Text>
      <View style={common.group}>
        <View style={common.row}>
          <MeAvatar size={36} />
          <Text style={[common.rowTitle, common.rowText]}>You</Text>
          <Text style={[common.rowAmount, !outcome.ok && common.mutedAmount]}>{outcome.ok ? formatINR(outcome.split.mySharePaise) : '—'}</Text>
        </View>
        {form.people.map((person) => {
          const share = shareOf.get(person.id);
          return (
            <View key={person.id} style={common.row}>
              <View style={common.divider} />
              <PersonAvatar id={person.id} name={person.name} size={36} />
              <View style={common.rowText}>
                <Text style={common.rowTitle} numberOfLines={1}>
                  {person.name}
                </Text>
                {share === undefined && outcome.ok ? <Text style={common.rowMeta}>No items yet</Text> : null}
              </View>
              <Text style={[common.rowAmount, share === undefined && common.mutedAmount]}>{share !== undefined ? formatINR(share) : '—'}</Text>
            </View>
          );
        })}
      </View>

      <BillStatus
        message={
          outcome.ok
            ? outcome.split.shares.length > 0
              ? `Bill total ${formatINR(outcome.totalPaise)} · others pay whole rupees, you take the rest`
              : 'Only you had items, so this bill is not split.'
            : outcome.message
        }
        ok={outcome.ok}
        quiet={form.isEmpty}
      />
    </>
  );
}
