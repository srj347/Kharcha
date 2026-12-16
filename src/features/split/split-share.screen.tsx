import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useRef, useState, type ComponentRef } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getBill } from '@/db/bills.repo';
import { getPerson, getSplitShares, getSplitSummary, listPersonShares } from '@/db/splits.repo';
import { SplitMode, type TransactionRow } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { personBill } from '@/features/bills/bill-format';
import { HeaderButton } from '@/shared/components/header-button.component';
import { colors } from '@/shared/styles/tokens';
import { showToast } from '@/shared/toast/toast.store';

import { chooseCollectMethod } from './choose-payee';
import { getCollectMethod, listUpiMethods, toPayee } from './payee';
import { ShareCard } from './share-card.component';
import { sendWhatsAppText, shareCardImage } from './share-split';
import { common } from './split-common.styles';
import { firstName, shareGroup, sharePersonInSplit, sharePersonTotal, type ShareModel, type SplitExpense } from './split-format';
import { styles } from './split-share.styles';

interface ShareParams {
  [key: string]: string | undefined;
  transactionId?: string;
  personId?: string;
}

interface Prepared {
  model: ShareModel;
  phone: string | null; // opens the person's own chat
  recipient: string | null; // first name; null for a group
}

function toSplitExpense(expense: TransactionRow): SplitExpense {
  return {
    title: expense.note || expense.categoryName,
    amountPaise: expense.amountPaise,
    mySharePaise: expense.mySharePaise ?? 0,
    mode: expense.splitMode ?? SplitMode.Equal,
    occurredAt: expense.occurredAt,
  };
}

function prepare(transactionId: string | undefined, personId: string | undefined, now: number): Prepared | null {
  const payee = toPayee(getCollectMethod());
  if (transactionId) {
    const summary = getSplitSummary(transactionId);
    if (!summary) return null;
    const shares = getSplitShares(transactionId);
    // A bill split by who had what lists each person's items.
    const bill = getBill(transactionId);
    const parts = shares.map((share) => ({
      name: share.personName,
      sharePaise: share.sharePaise,
      paid: share.paidAt !== null,
      bill: bill ? personBill(bill, share.personId, share.sharePaise) : undefined,
    }));
    const base = toSplitExpense(summary.transaction);
    const expense = bill ? { ...base, byItems: true, myBill: personBill(bill, null, base.mySharePaise) } : base;
    if (!personId) return { model: shareGroup(expense, parts, payee, now), phone: null, recipient: null };
    const index = shares.findIndex((share) => share.personId === personId);
    if (index < 0) return null;
    return { model: sharePersonInSplit(expense, parts, parts[index], payee, now), phone: shares[index].personPhone, recipient: firstName(shares[index].personName) };
  }
  if (!personId) return null;
  const person = getPerson(personId);
  const items = listPersonShares(personId)
    .filter((share) => share.paidAt === null)
    .map((share) => ({ expense: toSplitExpense(share.expense), sharePaise: share.sharePaise, othersCount: getSplitShares(share.transactionId).length }));
  if (!person || items.length === 0) return null;
  return { model: sharePersonTotal(person.name, items, payee, now), phone: person.phone, recipient: firstName(person.name) };
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/split');
}

export function SplitShareScreen() {
  const { transactionId, personId } = useLocalSearchParams<ShareParams>();
  const insets = useSafeAreaInsets();
  const [openedAt] = useState(() => Date.now());
  const data = useDbQuery(
    () => ({ prepared: prepare(transactionId, personId, openedAt), payee: toPayee(getCollectMethod()), upiCount: listUpiMethods().length }),
    `split-share-${transactionId ?? ''}-${personId ?? ''}`,
  );
  const card = useRef<ComponentRef<typeof View>>(null);
  const [busy, setBusy] = useState(false);
  const { prepared, payee, upiCount } = data;

  if (!prepared) {
    return (
      <View style={[common.screen, styles.missing]}>
        <Stack.Screen options={{ title: 'Send', headerLeft: () => <HeaderButton label="Done" onPress={close} /> }} />
        <Text style={common.rowMeta}>Nothing is due here.</Text>
      </View>
    );
  }

  const { model, phone, recipient } = prepared;

  async function shareImage() {
    if (busy) return;
    setBusy(true);
    try {
      const shared = await shareCardImage(card, model.message);
      if (shared) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        showToast({ message: 'Sent. The message is on your clipboard too, if the chat needs it.' });
        close();
      }
    } catch (error: unknown) {
      console.warn('[split] share failed', error);
      Alert.alert('Could not share', 'Try again, or send the text only.');
    } finally {
      setBusy(false);
    }
  }

  async function sendText() {
    try {
      await sendWhatsAppText(phone, model.message);
    } catch (error: unknown) {
      console.warn('[split] WhatsApp failed', error);
      Alert.alert('Could not open WhatsApp', 'Try sharing the card instead.');
    }
  }

  return (
    <View style={common.screen}>
      <Stack.Screen options={{ title: recipient ? `Send to ${recipient}` : 'Share the split', headerLeft: () => <HeaderButton label="Done" onPress={close} /> }} />
      <ScrollView contentContainerStyle={[common.content, styles.content]}>
        <View style={styles.preview}>
          <ShareCard ref={card} model={model} payee={payee} />
        </View>

        {payee ? (
          <Pressable accessibilityRole="button" onPress={chooseCollectMethod} style={({ pressed }) => [styles.payeeRow, pressed && styles.pressed]}>
            <SymbolView name="qrcode" size={15} tintColor={colors.textMuted} />
            <Text style={styles.payeeText} numberOfLines={1}>
              Paid to {payee.upiId}
            </Text>
            <Text style={styles.payeeChange}>{upiCount > 1 ? 'Change' : 'Add another'}</Text>
          </Pressable>
        ) : (
          <Pressable accessibilityRole="button" onPress={chooseCollectMethod} style={({ pressed }) => [styles.noPayee, pressed && styles.pressed]}>
            <SymbolView name="qrcode.viewfinder" size={22} tintColor={colors.accent} />
            <View style={common.rowText}>
              <Text style={common.rowTitle}>Add your UPI ID</Text>
              <Text style={common.rowMeta}>The card then gets a QR code with the amount filled in.</Text>
            </View>
            <SymbolView name="chevron.right" size={12} weight="semibold" tintColor={colors.textMuted} />
          </Pressable>
        )}
      </ScrollView>

      <View style={[styles.actions, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={shareImage}
          style={({ pressed }) => [common.primaryButton, (pressed || busy) && styles.pressed]}>
          <SymbolView name="square.and.arrow.up" size={17} weight="semibold" tintColor={colors.onAccent} />
          <Text style={common.primaryText}>{busy ? 'Preparing…' : 'Share card on WhatsApp'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={sendText} style={({ pressed }) => [common.textButton, pressed && styles.pressed]}>
          <Text style={styles.textOnly}>{phone && recipient ? `Message ${recipient} without the card` : 'Send as text only'}</Text>
        </Pressable>
      </View>
    </View>
  );
}
