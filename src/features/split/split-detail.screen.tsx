import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { getBill } from '@/db/bills.repo';
import { getSplitShares, getSplitSummary, removeSplit, setSharePaid } from '@/db/splits.repo';
import { SplitMode, type SplitShare } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { itemNames, personBill } from '@/features/bills/bill-format';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { HeaderButton } from '@/shared/components/header-button.component';
import { colors } from '@/shared/styles/tokens';
import { showToast } from '@/shared/toast/toast.store';
import { formatDayLabel, dayKey } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

import { PaidCheck } from './paid-check.component';
import { PersonAvatar } from './person-avatar.component';
import { common } from './split-common.styles';
import { styles } from './split-detail.styles';
import { firstName } from './split-format';
import { openSplitEditor, openSplitShare } from './split-navigation';

interface DetailParams {
  [key: string]: string | undefined;
  transactionId?: string;
}

export function SplitDetailScreen() {
  const { transactionId = '' } = useLocalSearchParams<DetailParams>();
  const data = useDbQuery(
    () => ({ summary: getSplitSummary(transactionId), shares: getSplitShares(transactionId), bill: getBill(transactionId) }),
    `split-detail-${transactionId}`,
  );
  const { summary, shares, bill } = data;

  // The expense was deleted or its split removed somewhere else: leave.
  useEffect(() => {
    if (!summary && router.canGoBack()) router.back();
  }, [summary]);

  if (!summary) {
    return (
      <View style={[common.screen, styles.missing]}>
        <Stack.Screen options={{ title: 'Split', headerRight: () => null }} />
        <Text style={common.rowMeta}>This expense is not split.</Text>
      </View>
    );
  }

  const expense = summary.transaction;
  const title = expense.note || expense.categoryName;
  const mine = expense.mySharePaise ?? 0;
  const settled = summary.paidCount === summary.peopleCount;
  const how = bill ? 'by items' : expense.splitMode === SplitMode.Custom ? 'by amount' : 'equally';
  // A bill: each row says what the person had.
  const itemsOf = (personId: string | null, sharePaise: number) => (bill ? itemNames(personBill(bill, personId, sharePaise).items) : '');

  function toggle(share: SplitShare) {
    const paid = share.paidAt === null;
    setSharePaid(share.transactionId, share.personId, paid);
    if (!paid) {
      void Haptics.selectionAsync();
      return;
    }
    const nowSettled = shares.every((item) => item.personId === share.personId || item.paidAt !== null);
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    showToast({
      message: nowSettled ? 'Everyone has paid. Split settled.' : `${firstName(share.personName)} paid ${formatINR(share.sharePaise)}`,
      actionLabel: 'Undo',
      onAction: () => setSharePaid(share.transactionId, share.personId, false),
    });
  }

  function confirmRemove() {
    Alert.alert('Remove this split?', `${formatINR(expense.amountPaise)} counts as your spend again. Who paid is forgotten.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          removeSplit(expense.id);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          showToast({ message: 'Split removed' });
          // The screen leaves by itself once the split is gone.
        },
      },
    ]);
  }

  return (
    <ScrollView style={common.screen} contentContainerStyle={[common.content, styles.content]}>
      <Stack.Screen options={{ title: 'Split', headerRight: () => <HeaderButton label="Edit" onPress={() => openSplitEditor(expense.id)} /> }} />

      <View style={styles.card}>
        <View style={styles.cardTop}>
          <CategoryIcon icon={expense.categoryIcon} tint={expense.categoryTint} />
          <View style={common.rowText}>
            <Text style={common.rowTitle} numberOfLines={1}>
              {title}
            </Text>
            <Text style={common.rowMeta}>{formatDayLabel(dayKey(expense.occurredAt))}</Text>
          </View>
        </View>
        <Text style={styles.total}>{formatINR(expense.amountPaise)}</Text>
        <Text style={common.rowMeta}>
          Split {how} · your share {formatINR(mine)}
        </Text>
        <View style={styles.progressRow}>
          <Text style={[styles.progressText, settled && styles.settledText]}>
            {settled ? 'Settled' : `${formatINR(summary.owedPaise)} still due`}
          </Text>
          <Text style={common.rowMeta}>
            {summary.paidCount} of {summary.peopleCount} paid
          </Text>
        </View>
        <View style={common.progressTrack}>
          <Animated.View style={[common.progressFill, { width: `${(summary.paidCount / Math.max(summary.peopleCount, 1)) * 100}%` }]} />
        </View>
      </View>

      <Text style={common.sectionTitle}>PEOPLE</Text>
      <View style={common.group}>
        {shares.map((share, index) => {
          const paid = share.paidAt !== null;
          return (
            <View key={share.personId} style={common.row}>
              {index > 0 ? <View style={common.divider} /> : null}
              <PaidCheck paid={paid} name={share.personName} onToggle={() => toggle(share)} />
              <PersonAvatar id={share.personId} name={share.personName} size={36} />
              <View style={common.rowText}>
                <Text style={[common.rowTitle, paid && styles.paidName]} numberOfLines={1}>
                  {share.personName}
                </Text>
                <Text style={common.rowMeta} numberOfLines={2}>
                  {[paid ? 'Paid' : 'Owes you', itemsOf(share.personId, share.sharePaise)].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Text style={[common.rowAmount, paid && common.mutedAmount]}>{formatINR(share.sharePaise)}</Text>
              {!paid ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Send ${firstName(share.personName)} their share`}
                  onPress={() => openSplitShare({ transactionId: expense.id, personId: share.personId })}
                  hitSlop={6}
                  style={({ pressed }) => [common.iconButton, pressed && styles.pressed]}>
                  <SymbolView name="paperplane.fill" size={15} tintColor={colors.accent} />
                </Pressable>
              ) : null}
            </View>
          );
        })}
        {mine > 0 ? (
          <View style={common.row}>
            <View style={common.divider} />
            <View style={styles.checkSpace} />
            <View style={styles.meAvatar}>
              <Text style={styles.meText}>ME</Text>
            </View>
            <View style={common.rowText}>
              <Text style={common.rowTitle}>You</Text>
              <Text style={common.rowMeta} numberOfLines={2}>
                {['Counts as your spend', itemsOf(null, mine)].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Text style={[common.rowAmount, common.mutedAmount]}>{formatINR(mine)}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.hint}>Tap the circle when someone pays you back.</Text>

      <Pressable
        accessibilityRole="button"
        onPress={() => openSplitShare({ transactionId: expense.id })}
        style={({ pressed }) => [common.primaryButton, styles.shareButton, pressed && styles.pressed]}>
        <SymbolView name="square.and.arrow.up" size={17} weight="semibold" tintColor={colors.onAccent} />
        <Text style={common.primaryText}>Share with the group</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push({ pathname: '/entry', params: { id: expense.id } })}
        style={({ pressed }) => [common.secondaryButton, pressed && styles.pressed]}>
        <Text style={common.secondaryText}>Open the expense</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={confirmRemove} style={common.textButton}>
        <Text style={common.dangerText}>Remove split</Text>
      </Pressable>
    </ScrollView>
  );
}
