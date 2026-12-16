import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { listPersonBalances, listRecentUnsplit, listSplits } from '@/db/splits.repo';
import type { PersonBalance, SplitSummary, TransactionRow } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { openBillEditor } from '@/features/bills/bill-navigation';
import { itemCountLabel } from '@/features/bills/bill-format';
import { CategoryIcon } from '@/shared/components/category-icon.component';
import { TabScrollView } from '@/shared/components/tab-scroll-view.component';
import { useCountUp } from '@/shared/hooks/use-count-up.hook';
import { useNow } from '@/shared/hooks/use-now.hook';
import { layout } from '@/shared/motion/motion';
import { colors } from '@/shared/styles/tokens';
import { formatShortDate } from '@/shared/utils/date';
import { formatINR } from '@/shared/utils/money';

import { chooseCollectMethod } from './choose-payee';
import { getCollectMethod } from './payee';
import { PersonAvatar } from './person-avatar.component';
import { common } from './split-common.styles';
import { SplitEmpty } from './split-empty.component';
import { firstName, joinNames } from './split-format';
import { openSplitDetail, openSplitEditor, openSplitPerson, openSplitShare } from './split-navigation';
import { styles } from './split.styles';

const TAB_BAR_SPACE = 96;
const SPLIT_LIMIT = 60;

function load() {
  return {
    balances: listPersonBalances(),
    splits: listSplits(SPLIT_LIMIT),
    recent: listRecentUnsplit(5),
    collect: getCollectMethod(),
  };
}

function PersonRow({ balance, first, now }: { balance: PersonBalance; first: boolean; now: number }) {
  const open = balance.openCount === 1 ? '1 expense' : `${balance.openCount} expenses`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${balance.name} owes you ${formatINR(balance.owedPaise)}`}
      onPress={() => openSplitPerson(balance.id)}
      style={({ pressed }) => [common.row, pressed && common.rowPressed]}>
      {!first ? <View style={common.divider} /> : null}
      <PersonAvatar id={balance.id} name={balance.name} />
      <View style={common.rowText}>
        <Text style={common.rowTitle} numberOfLines={1}>
          {balance.name}
        </Text>
        <Text style={common.rowMeta} numberOfLines={1}>
          {open} · last {formatShortDate(balance.lastAt, now)}
        </Text>
      </View>
      <Text style={common.rowAmount}>{formatINR(balance.owedPaise)}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Send ${firstName(balance.name)} a payment request`}
        onPress={() => openSplitShare({ personId: balance.id })}
        hitSlop={6}
        style={({ pressed }) => [common.iconButton, pressed && styles.pressed]}>
        <SymbolView name="paperplane.fill" size={15} tintColor={colors.accent} />
      </Pressable>
    </Pressable>
  );
}

export function SplitRow({ split, first, now }: { split: SplitSummary; first: boolean; now: number }) {
  const expense = split.transaction;
  const settled = split.paidCount === split.peopleCount;
  const progress = split.peopleCount > 0 ? split.paidCount / split.peopleCount : 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${expense.note || expense.categoryName}, ${settled ? 'settled' : `${formatINR(split.owedPaise)} due`}`}
      onPress={() => openSplitDetail(expense.id)}
      style={({ pressed }) => [common.row, pressed && common.rowPressed]}>
      {!first ? <View style={common.divider} /> : null}
      <CategoryIcon icon={expense.categoryIcon} tint={expense.categoryTint} />
      <View style={common.rowText}>
        <Text style={common.rowTitle} numberOfLines={1}>
          {expense.note || expense.categoryName}
        </Text>
        <Text style={common.rowMeta} numberOfLines={1}>
          {[formatShortDate(expense.occurredAt, now), joinNames(split.names.map(firstName)), itemCountLabel(expense.billItemCount)].filter(Boolean).join(' · ')}
        </Text>
        {!settled ? (
          <View style={common.progressTrack}>
            <View style={[common.progressFill, { width: `${Math.max(progress * 100, 4)}%` }]} />
          </View>
        ) : null}
      </View>
      <View style={styles.splitRight}>
        {settled ? (
          <View style={styles.settledTag}>
            <SymbolView name="checkmark" size={11} weight="bold" tintColor={colors.accent} />
            <Text style={styles.settledText}>Settled</Text>
          </View>
        ) : (
          <Text style={common.rowAmount}>{formatINR(split.owedPaise)}</Text>
        )}
        <Text style={common.rowMeta}>
          {settled ? formatINR(expense.amountPaise) : `${split.paidCount} of ${split.peopleCount} paid`}
        </Text>
      </View>
    </Pressable>
  );
}

function RecentRow({ expense, first, now }: { expense: TransactionRow; first: boolean; now: number }) {
  return (
    <View style={common.row}>
      {!first ? <View style={common.divider} /> : null}
      <CategoryIcon icon={expense.categoryIcon} tint={expense.categoryTint} />
      <View style={common.rowText}>
        <Text style={common.rowTitle} numberOfLines={1}>
          {expense.note || expense.categoryName}
        </Text>
        <Text style={common.rowMeta}>
          {[formatShortDate(expense.occurredAt, now), formatINR(expense.amountPaise), itemCountLabel(expense.billItemCount)].filter(Boolean).join(' · ')}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Split ${expense.note || expense.categoryName}`}
        onPress={() => openSplitEditor(expense.id)}
        style={({ pressed }) => [styles.splitPill, pressed && styles.pressed]}>
        <SymbolView name="person.2.fill" size={13} tintColor={colors.accent} />
        <Text style={styles.splitPillText}>Split</Text>
      </Pressable>
    </View>
  );
}

export function SplitScreen() {
  const insets = useSafeAreaInsets();
  const now = useNow();
  const data = useDbQuery(load, 'split-tab');
  const owedPaise = data.balances.reduce((sum, balance) => sum + balance.owedPaise, 0);
  // Rolls to the new amount when a friend pays or a new split is made.
  const shownOwedPaise = useCountUp(owedPaise);
  const open = data.splits.filter((split) => split.paidCount < split.peopleCount);
  const settled = data.splits.filter((split) => split.paidCount === split.peopleCount);
  const isEmpty = data.splits.length === 0;

  const heroSubtitle =
    data.balances.length > 0
      ? `from ${data.balances.length === 1 ? '1 person' : `${data.balances.length} people`} · ${open.length === 1 ? '1 open split' : `${open.length} open splits`}`
      : isEmpty
        ? 'Split an expense and it shows here'
        : 'Everyone has paid you back';

  return (
    <TabScrollView style={common.screen} contentContainerStyle={[common.content, { paddingTop: 12, paddingBottom: insets.bottom + TAB_BAR_SPACE }]}>
      <Text style={styles.title} accessibilityRole="header">
        Split
      </Text>

      <View style={styles.hero}>
        <Text style={styles.heroLabel}>OWED TO YOU</Text>
        <Text style={styles.heroAmount} adjustsFontSizeToFit numberOfLines={1} accessibilityLabel={formatINR(owedPaise)}>
          {formatINR(shownOwedPaise)}
        </Text>
        <Text style={styles.heroSubtitle}>{heroSubtitle}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityHint="Chooses the UPI ID that friends pay to"
          onPress={chooseCollectMethod}
          style={({ pressed }) => [styles.collect, pressed && styles.pressed]}>
          <SymbolView name="qrcode" size={15} tintColor={colors.onAccent} />
          <Text style={styles.collectText} numberOfLines={1}>
            {data.collect ? `Friends pay you on ${data.collect.upiId ?? ''}` : 'Add your UPI ID to send a QR'}
          </Text>
          <SymbolView name="chevron.right" size={11} weight="semibold" tintColor={colors.onAccent} />
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        accessibilityHint="Scan or type the items on a bill and pick who had what"
        onPress={() => openBillEditor()}
        style={({ pressed }) => [common.secondaryButton, pressed && styles.pressed]}>
        <SymbolView name="list.bullet.rectangle.portrait" size={17} tintColor={colors.accent} />
        <Text style={common.secondaryText}>Split a bill by item</Text>
      </Pressable>

      {data.balances.length > 0 ? (
        <Animated.View layout={layout()}>
          <Text style={common.sectionTitle}>WHO OWES YOU</Text>
          <View style={[common.group, styles.groupGap]}>
            {data.balances.map((balance, index) => (
              <PersonRow key={balance.id} balance={balance} first={index === 0} now={now} />
            ))}
          </View>
        </Animated.View>
      ) : null}

      {isEmpty ? <SplitEmpty /> : null}

      {open.length > 0 ? (
        <Animated.View layout={layout()}>
          <Text style={common.sectionTitle}>OPEN</Text>
          <View style={[common.group, styles.groupGap]}>
            {open.map((split, index) => (
              <SplitRow key={split.transaction.id} split={split} first={index === 0} now={now} />
            ))}
          </View>
        </Animated.View>
      ) : null}

      {data.recent.length > 0 ? (
        <Animated.View layout={layout()}>
          <Text style={common.sectionTitle}>SPLIT A RECENT EXPENSE</Text>
          <View style={[common.group, styles.groupGap]}>
            {data.recent.map((expense, index) => (
              <RecentRow key={expense.id} expense={expense} first={index === 0} now={now} />
            ))}
          </View>
        </Animated.View>
      ) : null}

      {settled.length > 0 ? (
        <Animated.View layout={layout()}>
          <Text style={common.sectionTitle}>SETTLED</Text>
          <View style={[common.group, styles.groupGap]}>
            {settled.map((split, index) => (
              <SplitRow key={split.transaction.id} split={split} first={index === 0} now={now} />
            ))}
          </View>
        </Animated.View>
      ) : null}
    </TabScrollView>
  );
}
