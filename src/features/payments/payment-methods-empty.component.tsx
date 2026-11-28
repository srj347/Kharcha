import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { CardNetwork, PaymentKind } from '@/db/types';
import { enter } from '@/shared/motion/motion';
import { colors } from '@/shared/styles/tokens';

import { PaymentCard, type CardFace } from './payment-card.component';
import { KIND_LABELS, KIND_SYMBOLS } from './payment-format';
import { openPaymentEditor } from './payment-navigation';
import { styles } from './payment-methods-empty.styles';
import { WHATSAPP_GREEN, WhatsAppIcon } from './whatsapp-icon.component';

// Payment methods before the first card: a drawn card and a WhatsApp cue show
// "save once, share in two taps" in place of a paragraph. VoiceOver reads one
// label for the picture; the add tiles stay separate buttons.

const ADD_TILES = [PaymentKind.CreditCard, PaymentKind.DebitCard, PaymentKind.BankAccount, PaymentKind.Upi];

// Not a real card: a sample face for the picture only.
const SAMPLE_CARD: CardFace = {
  kind: PaymentKind.CreditCard,
  label: 'Sample card',
  issuer: 'Your bank',
  holderName: 'A Sharma',
  last4: '4821',
  network: CardNetwork.Visa,
  expiry: '08/29',
  ifsc: null,
  upiId: null,
  tint: 'green',
};

const PICTURE_LABEL = 'A saved card, shared on WhatsApp in two taps.';

export function PaymentMethodsEmpty() {
  return (
    <Animated.View entering={enter()} style={styles.container}>
      <View style={styles.picture} accessible accessibilityRole="image" accessibilityLabel={PICTURE_LABEL}>
        <View style={styles.backCard} />
        <View style={styles.card} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <PaymentCard method={SAMPLE_CARD} />
        </View>
        <View style={styles.bubble} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.bubbleIcon}>
            <WhatsAppIcon size={16} />
          </View>
          <Text style={styles.bubbleText} numberOfLines={1}>
            Card details sent
          </Text>
          <SymbolView name="checkmark" size={11} weight="bold" tintColor={WHATSAPP_GREEN} />
        </View>
      </View>

      <View style={styles.copy}>
        <Text style={styles.title}>Your cards, one tap away</Text>
        <Text style={styles.text}>Save cards, bank accounts and UPI IDs once. Share them on WhatsApp in two taps.</Text>
      </View>

      <View style={styles.tiles}>
        {ADD_TILES.map((kind) => (
          <Pressable
            key={kind}
            accessibilityRole="button"
            accessibilityLabel={`Add ${KIND_LABELS[kind]}`}
            onPress={() => openPaymentEditor({ kind })}
            style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}>
            <SymbolView name={KIND_SYMBOLS[kind] as SFSymbol} size={20} tintColor={colors.accent} />
            <Text style={styles.tileText} numberOfLines={1}>
              {kind === PaymentKind.Upi ? 'UPI ID' : KIND_LABELS[kind]}
            </Text>
            <SymbolView name="plus" size={12} weight="bold" tintColor={colors.textMuted} />
          </Pressable>
        ))}
      </View>
    </Animated.View>
  );
}
