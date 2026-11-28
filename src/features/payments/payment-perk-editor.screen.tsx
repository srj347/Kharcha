import { DatePicker, Host } from '@expo/ui/swift-ui';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { addPaymentPerk, getPaymentPerk, PaymentPerkError, updatePaymentPerk } from '@/db/payment-methods.repo';
import { PerkKind } from '@/db/types';
import { HeaderButton } from '@/shared/components/header-button.component';
import { fadeIn } from '@/shared/motion/motion';
import { colors } from '@/shared/styles/tokens';
import { dayKey } from '@/shared/utils/date';

import { styles } from './payment-method-editor.styles';

const MAX_HEADLINE_LENGTH = 16;
const MAX_DETAIL_LENGTH = 60;
const DEFAULT_OFFER_DAYS = 30;

const PLACEHOLDERS: Record<PerkKind, { headline: string; detail: string }> = {
  [PerkKind.Benefit]: { headline: '5x', detail: 'Reward points on SmartBuy' },
  [PerkKind.Offer]: { headline: '10% off', detail: 'Myntra, min ₹3,000' },
};

function close() {
  router.back();
}

function fromDayKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

// Adds or edits one benefit or offer of a payment method. Opened with
// `methodId` (and `kind`) to add, or with `id` to edit.
export function PaymentPerkEditorScreen() {
  const params = useLocalSearchParams<{ methodId?: string; id?: string; kind?: string }>();
  const [existing] = useState(() => (params.id ? getPaymentPerk(params.id) : null));
  const [kind, setKind] = useState<PerkKind>(existing?.kind ?? (params.kind === PerkKind.Offer ? PerkKind.Offer : PerkKind.Benefit));
  const [headline, setHeadline] = useState(existing?.headline ?? '');
  const [detail, setDetail] = useState(existing?.detail ?? '');
  const [hasEnd, setHasEnd] = useState(existing ? existing.endsOn !== null : true);
  const [endsOn, setEndsOn] = useState(() => existing?.endsOn ?? dayKey(Date.now() + DEFAULT_OFFER_DAYS * 24 * 60 * 60 * 1000));
  const methodId = existing?.methodId ?? params.methodId ?? '';
  const canSave = headline.trim().length > 0 && methodId.length > 0;

  function save() {
    if (!canSave) return;
    const input = { kind, headline, detail, endsOn: kind === PerkKind.Offer && hasEnd ? endsOn : null };
    try {
      if (existing) updatePaymentPerk(existing.id, input);
      else addPaymentPerk(methodId, input);
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      close();
    } catch (error: unknown) {
      if (error instanceof PaymentPerkError) {
        Alert.alert('Cannot save', error.message);
        return;
      }
      console.warn('[payments] perk save failed', error);
      Alert.alert('Cannot save', 'Try again.');
    }
  }

  function CancelButton() {
    return <HeaderButton label="Cancel" onPress={close} />;
  }

  function SaveButton() {
    return <HeaderButton label="Save" onPress={save} disabled={!canSave} />;
  }

  const title = `${existing ? 'Edit' : 'New'} ${kind === PerkKind.Offer ? 'offer' : 'benefit'}`;

  return (
    <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title, headerLeft: CancelButton, headerRight: SaveButton }} />

      <View style={styles.segments} accessibilityRole="tablist">
        {[PerkKind.Benefit, PerkKind.Offer].map((value) => {
          const selected = value === kind;
          return (
            <Pressable
              key={value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                setKind(value);
                void Haptics.selectionAsync();
              }}
              style={[styles.segment, selected && styles.segmentSelected]}>
              <Text style={[styles.segmentText, selected && styles.segmentTextSelected]}>{value === PerkKind.Offer ? 'Offer' : 'Benefit'}</Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.form}>
        <View style={styles.field}>
          <View style={styles.fieldInner}>
            <Text style={styles.fieldLabel}>What you get</Text>
            <TextInput
              value={headline}
              onChangeText={setHeadline}
              placeholder={PLACEHOLDERS[kind].headline}
              placeholderTextColor={colors.textMuted}
              maxLength={MAX_HEADLINE_LENGTH}
              autoFocus={!existing}
              style={styles.input}
              accessibilityLabel="What you get"
            />
          </View>
        </View>
        <View style={styles.field}>
          <View style={styles.fieldInner}>
            <Text style={styles.fieldLabel}>Where or how</Text>
            <TextInput
              value={detail}
              onChangeText={setDetail}
              placeholder={PLACEHOLDERS[kind].detail}
              placeholderTextColor={colors.textMuted}
              maxLength={MAX_DETAIL_LENGTH}
              style={styles.input}
              accessibilityLabel="Where or how"
            />
          </View>
        </View>
        <Text style={styles.hint}>
          {kind === PerkKind.Offer
            ? 'An offer that has ended stays in the list in grey, so you can delete it later.'
            : 'Keep “What you get” short, like 5x, 12/yr or 1%. It shows large on the card screen.'}
        </Text>

        {kind === PerkKind.Offer ? (
          <Animated.View entering={fadeIn()}>
            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text style={styles.switchLabel}>Has an end date</Text>
              </View>
              <Switch style={{ alignSelf: 'center' }} value={hasEnd} onValueChange={setHasEnd} trackColor={{ true: colors.accent }} accessibilityLabel="Has an end date" />
            </View>
            {hasEnd ? (
              <View style={styles.switchRow}>
                <Text style={[styles.switchLabel, styles.switchText]}>Ends on</Text>
                <Host matchContents>
                  <DatePicker selection={fromDayKey(endsOn)} displayedComponents={['date']} onDateChange={(date) => setEndsOn(dayKey(date.getTime()))} />
                </Host>
              </View>
            ) : null}
          </Animated.View>
        ) : null}
      </View>
    </ScrollView>
  );
}
