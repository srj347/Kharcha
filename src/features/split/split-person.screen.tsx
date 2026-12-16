import * as Haptics from 'expo-haptics';
import { Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { getPerson, listPersonShares, markPersonPaid, markPersonUnpaid, setSharePaid, type PersonShare } from '@/db/splits.repo';
import { useDbQuery } from '@/db/use-db-query.hook';
import { itemCountLabel } from '@/features/bills/bill-format';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { useNow } from '@/shared/hooks/use-now.hook';
import { colors } from '@/shared/styles/tokens';
import { showToast } from '@/shared/toast/toast.store';
import { formatShortDate } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

import { PaidCheck } from './paid-check.component';
import { PersonAvatar } from './person-avatar.component';
import { common } from './split-common.styles';
import { firstName } from './split-format';
import { openSplitDetail, openSplitShare } from './split-navigation';
import { styles } from './split-person.styles';

interface PersonParams {
  [key: string]: string | undefined;
  personId?: string;
}

// "+91 98765 43210" for Indian numbers; other numbers with a plus only.
function formatPhone(phone: string): string {
  if (phone.length === 12 && phone.startsWith('91')) return `+91 ${phone.slice(2, 7)} ${phone.slice(7)}`;
  return `+${phone}`;
}

export function SplitPersonScreen() {
  const { personId = '' } = useLocalSearchParams<PersonParams>();
  const now = useNow();
  const data = useDbQuery(() => ({ person: getPerson(personId), shares: listPersonShares(personId) }), `split-person-${personId}`);
  const { person, shares } = data;

  if (!person) {
    return (
      <View style={[common.screen, styles.missing]}>
        <Stack.Screen options={{ title: '' }} />
        <Text style={common.rowMeta}>This person is not saved.</Text>
      </View>
    );
  }

  const unpaid = shares.filter((share) => share.paidAt === null);
  const owedPaise = unpaid.reduce((sum, share) => sum + share.sharePaise, 0);
  const name = firstName(person.name);

  function markAllPaid() {
    const changed = markPersonPaid(personId);
    if (changed.length === 0) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({ message: `${name} is all paid up`, actionLabel: 'Undo', onAction: () => markPersonUnpaid(personId, changed) });
  }

  function toggle(share: PersonShare) {
    const paid = share.paidAt === null;
    setSharePaid(share.transactionId, personId, paid);
    void (paid ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success) : Haptics.selectionAsync());
  }

  return (
    <ScrollView style={common.screen} contentContainerStyle={[common.content, styles.content]}>
      <Stack.Screen options={{ title: '' }} />

      <View style={styles.header}>
        <PersonAvatar id={person.id} name={person.name} size={72} />
        <Text style={styles.name}>{person.name}</Text>
        {person.phone ? <Text style={common.rowMeta}>{formatPhone(person.phone)}</Text> : null}
        <Text style={[styles.owed, owedPaise === 0 && styles.owedZero]}>{owedPaise > 0 ? formatINR(owedPaise) : 'All paid up'}</Text>
        {owedPaise > 0 ? <Text style={common.rowMeta}>{name} owes you</Text> : null}
      </View>

      {owedPaise > 0 ? (
        <>
          <Pressable
            accessibilityRole="button"
            onPress={() => openSplitShare({ personId })}
            style={({ pressed }) => [common.primaryButton, pressed && styles.pressed]}>
            <SymbolView name="paperplane.fill" size={16} tintColor={colors.onAccent} />
            <Text style={common.primaryText}>Ask {name} for {formatINR(owedPaise)}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={markAllPaid} style={({ pressed }) => [common.secondaryButton, pressed && styles.pressed]}>
            <SymbolView name="checkmark.circle" size={17} tintColor={colors.accent} />
            <Text style={common.secondaryText}>Mark all paid</Text>
          </Pressable>
        </>
      ) : null}

      <Text style={common.sectionTitle}>EXPENSES</Text>
      <View style={common.group}>
        {shares.map((share, index) => {
          const paid = share.paidAt !== null;
          const expense = share.expense;
          return (
            <Pressable
              key={share.transactionId}
              accessibilityRole="button"
              onPress={() => openSplitDetail(share.transactionId)}
              style={({ pressed }) => [common.row, pressed && common.rowPressed]}>
              {index > 0 ? <View style={common.divider} /> : null}
              <PaidCheck paid={paid} name={person.name} onToggle={() => toggle(share)} />
              <CategoryIcon icon={expense.categoryIcon} tint={expense.categoryTint} size="small" />
              <View style={common.rowText}>
                <Text style={[common.rowTitle, paid && styles.paidText]} numberOfLines={1}>
                  {expense.note || expense.categoryName}
                </Text>
                <Text style={common.rowMeta}>
                  {[formatShortDate(expense.occurredAt, now), `of ${formatINR(expense.amountPaise)}`, itemCountLabel(expense.billItemCount)].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Text style={[common.rowAmount, paid && common.mutedAmount]}>{formatINR(share.sharePaise)}</Text>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}
