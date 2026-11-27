import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, Linking, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';

import {
  countExpensesFor,
  deletePaymentPerk,
  getDefaultPaymentMethodId,
  getPaymentMethod,
  listPaymentAttachments,
  listPaymentPerks,
  setBillPaid,
  setDefaultPaymentMethodId,
  setPaymentNote,
} from '@/db/payment-methods.repo';
import { PaymentKind, PerkKind, type PaymentAttachment, type PaymentMethod, type PaymentPerk } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { HeaderButton } from '@/shared/components/header-button.component';
import { ListRow } from '@/shared/components/list-row.component';
import { useNow } from '@/shared/hooks/use-now.hook';
import { colors, tintColors } from '@/shared/styles/tokens';
import { showToast } from '@/shared/toast/toast.store';
import { dayKey, formatShortDate } from '@/shared/utils/date';

import {
  addAttachments,
  AttachmentSource,
  attachmentFile,
  CameraPermissionError,
  isImage,
  removeAllAttachments,
  removeAttachment,
  shareAttachment,
} from './payment-attachments';
import { billingDates, daysUntil, DUE_URGENT_DAYS, isBillPaid, relativeDays } from './payment-billing';
import { PaymentCard } from './payment-card.component';
import { buildShareText, formatCardNumber, isCard, isExpired, KIND_LABELS, maskedNumber, NETWORK_LABELS, type PaymentSecret } from './payment-format';
import { styles } from './payment-method.styles';
import { deletePaymentMethod } from './payment-methods.service';
import { openPaymentEditor, openPerkEditor } from './payment-navigation';
import { PressableScale } from './pressable-scale.component';
import { shareOnWhatsApp, shareText } from './share-payment';
import { usePaymentReveal } from './use-payment-reveal.hook';
import { WhatsAppIcon } from './whatsapp-icon.component';

interface Field {
  label: string;
  value: string; // what the row shows
  copy: string | null; // what Copy puts on the clipboard
  secret: boolean; // needs Face ID to show or copy
}

function fieldsOf(method: PaymentMethod, secret: PaymentSecret | null, unlocked: boolean): Field[] {
  const fields: Field[] = [];
  const hidden = '••••';
  const add = (label: string, value: string | null | undefined, isSecret = false, display?: string) => {
    if (!value) return;
    fields.push({ label, value: isSecret && !unlocked ? hidden : (display ?? value), copy: value, secret: isSecret });
  };
  if (isCard(method.kind)) {
    const number = secret?.number;
    if (number || method.last4) {
      fields.push({
        label: 'Card number',
        value: unlocked && number ? formatCardNumber(number, method.network) : maskedNumber(method.last4),
        copy: number ?? null,
        secret: true,
      });
    }
    add('Name on card', method.holderName);
    add('Expiry', method.expiry);
    if (secret?.cvv || !unlocked) add('CVV', secret?.cvv ?? 'cvv', true, secret?.cvv);
    add('Network', method.network ? NETWORK_LABELS[method.network] : null);
    add('Bank', method.issuer);
  } else if (method.kind === PaymentKind.BankAccount) {
    fields.push({ label: 'Account number', value: unlocked && secret?.number ? secret.number : maskedNumber(method.last4), copy: secret?.number ?? null, secret: true });
    add('Account holder', method.holderName);
    add('IFSC', method.ifsc);
    add('Bank', method.issuer);
  } else if (method.kind === PaymentKind.Upi) {
    add('UPI ID', method.upiId);
    add('Name', method.holderName);
    add('Bank', method.issuer);
  }
  return fields;
}

// Offers that end within this many days show the end date in the warning colour.
const OFFER_ENDING_DAYS = 7;

function fromDayKey(key: string): number {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day).getTime();
}

function BillTile({ label, time, now, urgent, paid = false }: { label: string; time: number; now: number; urgent: boolean; paid?: boolean }) {
  const palette = paid ? tintColors.green : tintColors.orange;
  const tinted = paid || urgent;
  return (
    <View style={[styles.billTile, tinted && { backgroundColor: palette.background }]}>
      <Text style={[styles.billLabel, tinted && { color: palette.foreground }]}>{label}</Text>
      <Text style={[styles.billDate, tinted && { color: palette.foreground }]}>{formatShortDate(time, now)}</Text>
      <Text style={[styles.billLabel, tinted && { color: palette.foreground }]}>{paid ? 'Paid' : relativeDays(daysUntil(time, now))}</Text>
    </View>
  );
}

function OfferEnd({ endsOn, now }: { endsOn: string | null; now: number }) {
  if (!endsOn) return null;
  const ended = endsOn < dayKey(now);
  const ending = !ended && daysUntil(fromDayKey(endsOn), now) <= OFFER_ENDING_DAYS;
  const palette = tintColors.orange;
  return (
    <View style={[styles.offerChip, ending && { backgroundColor: palette.background }]}>
      <Text style={[styles.offerChipText, ending && { color: palette.foreground }]}>
        {ended ? 'Ended' : `Ends ${formatShortDate(fromDayKey(endsOn), now)}`}
      </Text>
    </View>
  );
}

function load(id: string) {
  return {
    method: getPaymentMethod(id),
    perks: listPaymentPerks(id),
    attachments: listPaymentAttachments(id),
    isDefault: getDefaultPaymentMethodId() === id,
    expenses: countExpensesFor(id),
  };
}

export function PaymentMethodScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { method, perks, attachments, isDefault, expenses } = useDbQuery(() => load(id), `payment-method-${id}`);
  const { unlocked, secret, unlock, lock, pin, hasPin, revealPin, hidePin } = usePaymentReveal(id);
  const now = useNow();
  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  // A note typed just before Back is saved when the screen closes.
  const unsavedNote = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (unsavedNote.current !== null) setPaymentNote(id, unsavedNote.current);
    },
    [id],
  );

  if (!method) {
    return <Text style={styles.missing}>This payment method was removed.</Text>;
  }

  const shareable = method.kind !== PaymentKind.Cash;
  const hasSecret = method.kind === PaymentKind.BankAccount || isCard(method.kind);
  const fields = fieldsOf(method, secret, unlocked);
  const numberMissing = unlocked && hasSecret && !secret?.number;
  const expired = isCard(method.kind) && isExpired(method.expiry, now);
  const current = method;
  const card = isCard(method.kind);
  const billing = method.kind === PaymentKind.CreditCard ? billingDates(method.statementDay, method.dueDay, now) : null;
  const hasBilling = billing !== null && (billing.nextStatement !== null || billing.nextDue !== null);
  const nextDue = billing?.nextDue ?? null;
  const billPaid = isBillPaid(method.billPaidFor, nextDue);
  const benefits = perks.filter((perk) => perk.kind === PerkKind.Benefit);
  const offers = perks.filter((perk) => perk.kind === PerkKind.Offer);
  const today = dayKey(now);

  async function toggleReveal() {
    if (!hasSecret) return;
    if (unlocked) {
      lock();
      return;
    }
    const loaded = await unlock(`Show ${current.label}`);
    if (loaded) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  async function copyField(field: Field) {
    let value = field.copy;
    if (field.secret) {
      const loaded = await unlock(`Copy ${field.label.toLowerCase()}`);
      if (!loaded) return;
      value = field.label === 'CVV' ? (loaded.cvv ?? null) : (loaded.number ?? null);
    }
    if (!value) return;
    await Clipboard.setStringAsync(value);
    void Haptics.selectionAsync();
    showToast({ message: `${field.label} copied` });
  }

  async function share(where: 'whatsapp' | 'other') {
    const loaded = hasSecret ? await unlock(`Share ${current.label}`) : {};
    if (!loaded) return;
    const text = buildShareText(current, loaded);
    try {
      if (where === 'whatsapp') await shareOnWhatsApp(text);
      else await shareText(text);
    } catch (error: unknown) {
      console.warn('[payments] share failed', error);
      Alert.alert('Could not share', 'Try again.');
    }
  }

  // The PIN needs Face ID every time. It is never copied or shared.
  // Marks the bill due on the next due date as paid, or undoes it. The next
  // bill has a new due date, so it shows as unpaid again by itself.
  function toggleBillPaid() {
    if (nextDue === null) return;
    setBillPaid(current.id, billPaid ? null : dayKey(nextDue));
    void Haptics.notificationAsync(billPaid ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success);
  }

  async function pressPin() {
    if (pin) {
      hidePin();
      return;
    }
    if (!hasPin) {
      await edit();
      return;
    }
    if (await revealPin()) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }

  function openPerk(perk: PaymentPerk) {
    const options = ['Edit', 'Delete', 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: perk.headline, message: perk.detail || undefined, options, destructiveButtonIndex: 1, cancelButtonIndex: 2 },
      (index) => {
        if (index === 0) openPerkEditor({ id: perk.id });
        if (index === 1) {
          deletePaymentPerk(perk.id);
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }
      },
    );
  }

  function changeNote(text: string) {
    setNoteDraft(text);
    unsavedNote.current = text;
  }

  function saveNote() {
    if (noteDraft !== null && noteDraft.trim() !== current.note) setPaymentNote(current.id, noteDraft);
    unsavedNote.current = null;
    setNoteDraft(null);
  }

  function toggleDefault(on: boolean) {
    setDefaultPaymentMethodId(on ? current.id : null);
    void Haptics.selectionAsync();
  }

  async function add(source: AttachmentSource) {
    try {
      const added = await addAttachments(current.id, source);
      if (added.length > 0) void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error: unknown) {
      if (error instanceof CameraPermissionError) {
        Alert.alert('Camera is off for Kharcha', 'Turn on the camera for Kharcha in Settings to take a photo.', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
      console.warn('[payments] attachment failed', error);
      Alert.alert('Could not attach the file', 'Try again.');
    }
  }

  function chooseAttachmentSource() {
    const options = ['Take photo', 'Choose from Photos', 'Choose a file (PDF)', 'Cancel'];
    const sources = [AttachmentSource.Camera, AttachmentSource.Photos, AttachmentSource.Files];
    ActionSheetIOS.showActionSheetWithOptions({ title: 'Attach a card photo, QR code or document', options, cancelButtonIndex: 3 }, (index) => {
      const source = sources[index];
      if (source) void add(source);
    });
  }

  async function openAttachment(attachment: PaymentAttachment) {
    if (!(await unlock('Open attachment'))) return;
    const options = ['Share…', 'Delete', 'Cancel'];
    ActionSheetIOS.showActionSheetWithOptions({ title: attachment.name, options, destructiveButtonIndex: 1, cancelButtonIndex: 2 }, (index) => {
      if (index === 0) void shareAttachment(attachment).catch((error: unknown) => console.warn('[payments] share file failed', error));
      if (index === 1) {
        removeAttachment(attachment);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    });
  }

  async function edit() {
    if (hasSecret && !(await unlock(`Edit ${current.label}`))) return;
    openPaymentEditor({ id: current.id });
  }

  function confirmDelete() {
    const kept = expenses > 0 ? ` Your ${expenses === 1 ? '1 expense keeps' : `${expenses} expenses keep`} the name “${current.label}”.` : '';
    const what = hasSecret
      ? `Its numbers${card ? ', PIN' : ''}, benefits, offers, note and attachments are removed from this iPhone.`
      : 'Its benefits, offers, note and attachments are removed from this iPhone.';
    Alert.alert(`Delete ${current.label}?`, `${what}${kept} You cannot undo this.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          removeAllAttachments(current.id);
          void deletePaymentMethod(current.id).catch((error: unknown) => console.warn('[payments] keychain delete failed', error));
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
          router.back();
        },
      },
    ]);
  }

  function EditButton() {
    return <HeaderButton label="Edit" onPress={() => void edit()} />;
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      automaticallyAdjustKeyboardInsets
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: method.label, headerRight: EditButton }} />

      <Animated.View entering={FadeInDown.springify().damping(18)}>
        <PressableScale
          accessibilityLabel={`${method.label}, ${KIND_LABELS[method.kind]}`}
          accessibilityHint={hasSecret ? (unlocked ? 'Hides the full number' : 'Shows the full number after Face ID') : undefined}
          onPress={() => void toggleReveal()}>
          <PaymentCard method={method} number={unlocked ? secret?.number : null} cvv={unlocked ? secret?.cvv : null} isDefault={isDefault} />
        </PressableScale>
      </Animated.View>

      {hasSecret || shareable ? (
        <View style={styles.actionRow}>
          <Text style={styles.cardHint}>
            {hasSecret ? (unlocked ? 'Shown for one minute. Tap the card to hide it.' : 'Tap the card to see the full number.') : 'Share these details.'}
            {expired ? ' This card has expired.' : ''}
          </Text>
          {shareable ? (
            <>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share on WhatsApp"
                accessibilityHint="Opens WhatsApp with the details typed in"
                hitSlop={4}
                onPress={() => void share('whatsapp')}
                style={({ pressed }) => [styles.roundButton, styles.whatsappButton, pressed && styles.pressed]}>
                <WhatsAppIcon size={24} />
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share with another app"
                hitSlop={4}
                onPress={() => void share('other')}
                style={({ pressed }) => [styles.roundButton, styles.moreButton, pressed && styles.pressed]}>
                <SymbolView name="square.and.arrow.up" size={18} tintColor={colors.accent} />
              </Pressable>
            </>
          ) : null}
        </View>
      ) : null}

      {numberMissing ? (
        <View style={styles.warning}>
          <SymbolView name="exclamationmark.triangle.fill" size={15} tintColor={colors.listening} />
          <Text style={styles.warningText}>The full number is not on this iPhone, for example after a move to a new phone. Tap Edit to type it again.</Text>
        </View>
      ) : null}

      {method.kind === PaymentKind.CreditCard ? (
        hasBilling && billing ? (
          <>
            <Text style={styles.sectionTitle}>BILLING · NOT SHARED</Text>
            <View style={styles.billing}>
              {billing.nextDue !== null ? (
                <BillTile
                  label="Payment due"
                  time={billing.nextDue}
                  now={now}
                  urgent={daysUntil(billing.nextDue, now) <= DUE_URGENT_DAYS}
                  paid={billPaid}
                />
              ) : null}
              {billing.nextStatement !== null ? <BillTile label="Next bill made" time={billing.nextStatement} now={now} urgent={false} /> : null}
            </View>
            {nextDue !== null ? (
              <Pressable
                accessibilityRole="button"
                accessibilityHint={billPaid ? 'Shows this bill as unpaid again' : 'Hides this bill from Bills due soon'}
                onPress={toggleBillPaid}
                style={({ pressed }) => [styles.paidButton, pressed && styles.pressed]}>
                <SymbolView name={billPaid ? 'arrow.uturn.backward' : 'checkmark.circle'} size={17} tintColor={colors.accent} />
                <Text style={styles.paidButtonText}>{billPaid ? 'Undo paid' : `Mark bill due ${formatShortDate(nextDue, now)} as paid`}</Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <ListRow first last symbol="calendar" label="Add bill and due dates" onPress={() => void edit()} />
        )
      ) : null}

      {fields.length > 0 ? (
        <View style={styles.group}>
          {fields.map((field, index) => (
            <Pressable
              key={field.label}
              accessibilityRole="button"
              accessibilityLabel={`${field.label}, ${field.secret && !unlocked ? 'hidden' : field.value}`}
              accessibilityHint="Copies it"
              onPress={() => void copyField(field)}
              style={({ pressed }) => [styles.fieldRow, index > 0 && styles.fieldDivider, pressed && styles.fieldPressed]}>
              <View style={styles.fieldText}>
                <Text style={styles.fieldLabel}>{field.label}</Text>
                <Animated.Text key={`${field.label}-${unlocked}`} entering={FadeIn.duration(220)} style={styles.fieldValue} selectable={false}>
                  {field.value}
                </Animated.Text>
              </View>
              <SymbolView name="doc.on.doc" size={16} tintColor={colors.accent} />
            </Pressable>
          ))}
        </View>
      ) : null}

      {card ? (
        <View style={styles.group}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={pin ? `ATM PIN, ${pin.split('').join(' ')}` : hasPin ? 'ATM PIN, hidden' : 'ATM PIN, not saved'}
            accessibilityHint={pin ? 'Hides the PIN' : hasPin ? 'Shows the PIN after Face ID' : 'Opens the editor to add it'}
            onPress={() => void pressPin()}
            style={({ pressed }) => [styles.fieldRow, pressed && styles.fieldPressed]}>
            <View style={styles.fieldText}>
              <Text style={styles.fieldLabel}>ATM PIN · Face ID each time · never shared</Text>
              <Animated.Text key={pin ? 'pin-shown' : 'pin-hidden'} entering={FadeIn.duration(220)} style={[styles.fieldValue, !hasPin && styles.fieldMuted]}>
                {pin ?? (hasPin ? '••••' : 'Not saved')}
              </Animated.Text>
            </View>
            <SymbolView name={pin ? 'eye.slash' : hasPin ? 'lock.fill' : 'plus'} size={16} tintColor={hasPin ? colors.textMuted : colors.accent} />
          </Pressable>
        </View>
      ) : null}

      <View style={styles.group}>
        <View style={styles.switchRow}>
          <View style={styles.fieldText}>
            <Text style={styles.switchLabel}>Default for new expenses</Text>
            <Text style={styles.switchHint}>Used when what you say or the bank SMS does not name a payment method.</Text>
          </View>
          <Switch value={isDefault} onValueChange={toggleDefault} trackColor={{ true: colors.accent }} accessibilityLabel="Default for new expenses" />
        </View>
      </View>

      {shareable ? (
        <>
          <Text style={styles.sectionTitle}>BENEFITS</Text>
          <View style={styles.perkGrid}>
            {benefits.map((perk, index) => (
              <Animated.View key={perk.id} entering={FadeIn.delay(index * 40)} style={styles.perkCell}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${perk.headline}, ${perk.detail}`}
                  accessibilityHint="Opens edit and delete options"
                  onPress={() => openPerk(perk)}
                  style={({ pressed }) => [styles.perkTile, pressed && styles.pressed]}>
                  <Text style={styles.perkHeadline} numberOfLines={1} adjustsFontSizeToFit>
                    {perk.headline}
                  </Text>
                  {perk.detail ? (
                    <Text style={styles.perkDetail} numberOfLines={3}>
                      {perk.detail}
                    </Text>
                  ) : null}
                </Pressable>
              </Animated.View>
            ))}
            <View style={styles.perkCell}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add benefit"
                onPress={() => openPerkEditor({ methodId: current.id, kind: PerkKind.Benefit })}
                style={({ pressed }) => [styles.perkTile, styles.perkAdd, pressed && styles.pressed]}>
                <SymbolView name="plus" size={20} weight="semibold" tintColor={colors.accent} />
                <Text style={styles.addText}>Add</Text>
              </Pressable>
            </View>
          </View>

          <Text style={styles.sectionTitle}>OFFERS</Text>
          <View style={styles.group}>
            {offers.map((perk, index) => {
              const ended = perk.endsOn !== null && perk.endsOn < today;
              return (
                <Pressable
                  key={perk.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${perk.headline}, ${perk.detail}${ended ? ', ended' : ''}`}
                  accessibilityHint="Opens edit and delete options"
                  onPress={() => openPerk(perk)}
                  style={({ pressed }) => [styles.fieldRow, index > 0 && styles.fieldDivider, pressed && styles.fieldPressed]}>
                  <View style={styles.fieldText}>
                    <Text style={[styles.offerHeadline, ended && styles.offerEnded]}>{perk.headline}</Text>
                    {perk.detail ? <Text style={[styles.fieldLabel, ended && styles.offerEnded]}>{perk.detail}</Text> : null}
                  </View>
                  <OfferEnd endsOn={perk.endsOn} now={now} />
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              onPress={() => openPerkEditor({ methodId: current.id, kind: PerkKind.Offer })}
              style={({ pressed }) => [styles.fieldRow, offers.length > 0 && styles.fieldDivider, pressed && styles.fieldPressed]}>
              <SymbolView name="plus" size={16} weight="semibold" tintColor={colors.accent} />
              <Text style={styles.addOfferText}>Add offer</Text>
            </Pressable>
          </View>

          <Text style={styles.sectionTitle}>NOTE</Text>
          <TextInput
            value={noteDraft ?? method.note}
            onChangeText={changeNote}
            onEndEditing={saveNote}
            placeholder="Fee waiver rules, customer care number, anything else"
            placeholderTextColor={colors.textMuted}
            multiline
            style={styles.noteInput}
            accessibilityLabel="Note"
          />
          <Text style={styles.footnote}>Benefits, offers and the note stay on this iPhone. They are not shared.</Text>

          <Text style={styles.sectionTitle}>ATTACHMENTS</Text>
          <View style={styles.attachments}>
            {attachments.map((attachment, index) => (
              <Animated.View key={attachment.id} entering={FadeIn.delay(index * 40)} style={styles.attachmentCell}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={attachment.name}
                  accessibilityHint="Opens share and delete options"
                  onPress={() => void openAttachment(attachment)}
                  style={({ pressed }) => [styles.attachment, pressed && styles.pressed]}>
                  {isImage(attachment) ? (
                    <Image source={{ uri: attachmentFile(attachment).uri }} style={styles.attachmentImage} contentFit="cover" transition={200} />
                  ) : (
                    <View style={styles.document}>
                      <SymbolView name="doc.richtext" size={26} tintColor={colors.accent} />
                      <Text style={styles.documentName} numberOfLines={2}>
                        {attachment.name}
                      </Text>
                    </View>
                  )}
                  {/* A photo of a card shows its number, so it stays covered until Face ID. */}
                  {!unlocked && isImage(attachment) ? (
                    <Animated.View entering={FadeIn.duration(150)} style={styles.attachmentCover}>
                      <SymbolView name="lock.fill" size={18} tintColor={colors.textMuted} />
                    </Animated.View>
                  ) : null}
                </Pressable>
              </Animated.View>
            ))}
            <View style={styles.attachmentCell}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add attachment"
                onPress={chooseAttachmentSource}
                style={({ pressed }) => [styles.attachment, styles.addAttachment, pressed && styles.pressed]}>
                <SymbolView name="plus" size={22} weight="semibold" tintColor={colors.accent} />
                <Text style={styles.addText}>Add</Text>
              </Pressable>
            </View>
          </View>
          <Text style={styles.footnote}>
            Photos of the card or a UPI QR code, or a PDF like a cancelled cheque. Photos stay covered until Face ID. Tap one to share it, for example on WhatsApp.
          </Text>
        </>
      ) : null}

      <Text style={styles.usage}>{expenses === 0 ? 'Not used for any expense yet.' : `Used for ${expenses} ${expenses === 1 ? 'expense' : 'expenses'}.`}</Text>

      <Pressable accessibilityRole="button" onPress={confirmDelete} style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}>
        <Text style={styles.deleteText}>Delete {KIND_LABELS[method.kind].toLowerCase()}</Text>
      </Pressable>
    </ScrollView>
  );
}
