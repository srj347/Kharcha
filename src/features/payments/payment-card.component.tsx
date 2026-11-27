import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { CardNetwork, PaymentKind, type CategoryTint, type PaymentMethod } from '@/db/types';
import { fadeIn } from '@/shared/motion/motion';
import { cardColors, tintColors } from '@/shared/styles/tokens';

import { styles } from './payment-card.styles';
import { formatCardNumber, isCard, KIND_LABELS, KIND_SYMBOLS, maskedNumber } from './payment-format';

export type CardFace = Pick<PaymentMethod, 'kind' | 'label' | 'issuer' | 'holderName' | 'last4' | 'network' | 'expiry' | 'ifsc' | 'upiId' | 'tint'>;

interface PaymentCardProps {
  method: CardFace;
  number?: string | null; // the full number, shown only after Face ID
  cvv?: string | null;
  isDefault?: boolean;
}

// Network marks drawn with views and text: no logo files, and they stay sharp.
export function NetworkMark({ network, small = false }: { network: CardNetwork | null; small?: boolean }) {
  if (network === null || network === CardNetwork.Other) return null;
  if (network === CardNetwork.Mastercard) {
    const size = small ? 14 : 26;
    return (
      <View style={styles.mastercard} accessibilityLabel="Mastercard">
        <View style={[styles.mcCircle, { width: size, height: size, borderRadius: size / 2, backgroundColor: '#EB001B' }]} />
        <View style={[styles.mcCircle, { width: size, height: size, borderRadius: size / 2, marginLeft: -size * 0.4, backgroundColor: '#F79E1B', opacity: 0.9 }]} />
      </View>
    );
  }
  const text = { visa: 'VISA', rupay: 'RuPay', amex: 'AMEX', diners: 'Diners', discover: 'DISCOVER' }[network];
  return (
    <Text style={[styles.networkText, network === CardNetwork.Visa && styles.visa, small && styles.networkSmall]} accessibilityLabel={text}>
      {text}
    </Text>
  );
}

function cardNumberText(method: CardFace, number: string | null | undefined): string {
  if (number) return isCard(method.kind) ? formatCardNumber(number, method.network) : number;
  if (!method.last4) return '';
  return isCard(method.kind) ? `••••  ••••  ••••  ${method.last4}` : maskedNumber(method.last4);
}

// A payment method drawn like the real card: issuer, number, name, expiry and
// network. Bank accounts and UPI IDs use the same shape, so the wallet looks
// like one set.
export function PaymentCard({ method, number, cvv, isDefault = false }: PaymentCardProps) {
  const background = cardColors[method.tint];
  const numberText = cardNumberText(method, number);
  const card = isCard(method.kind);

  return (
    <View style={[styles.card, { backgroundColor: background }]}>
      <View style={[styles.glow, styles.glowTop]} />
      <View style={[styles.glow, styles.glowBottom]} />

      <View style={styles.topRow}>
        <Text style={styles.issuer} numberOfLines={1}>
          {method.issuer || method.label}
        </Text>
        {isDefault ? (
          <View style={styles.defaultBadge}>
            <Text style={styles.defaultText}>DEFAULT</Text>
          </View>
        ) : (
          <Text style={styles.kind}>{KIND_LABELS[method.kind].toUpperCase()}</Text>
        )}
      </View>

      {card ? (
        <View style={styles.chip} />
      ) : (
        <SymbolView name={KIND_SYMBOLS[method.kind] as SFSymbol} size={26} tintColor="rgba(255,255,255,0.85)" style={styles.kindSymbol} />
      )}

      <View style={styles.middle}>
        {method.kind === PaymentKind.Upi ? (
          <Text style={styles.upiId} numberOfLines={1} adjustsFontSizeToFit>
            {method.upiId || 'name@bank'}
          </Text>
        ) : (
          // The key changes on reveal, so the new digits fade in.
          <Animated.Text key={number ? 'shown' : 'hidden'} entering={fadeIn()} style={styles.number} numberOfLines={1} adjustsFontSizeToFit>
            {numberText || (card ? '••••  ••••  ••••  ••••' : '••••')}
          </Animated.Text>
        )}
        {method.kind === PaymentKind.BankAccount && method.ifsc ? <Text style={styles.subLine}>IFSC {method.ifsc}</Text> : null}
      </View>

      <View style={styles.bottomRow}>
        <View style={styles.bottomText}>
          <Text style={styles.caption}>{card ? 'NAME ON CARD' : method.kind === PaymentKind.Upi ? 'NAME' : 'ACCOUNT HOLDER'}</Text>
          <Text style={styles.holder} numberOfLines={1}>
            {(method.holderName || '—').toUpperCase()}
          </Text>
        </View>
        {card ? (
          <View style={styles.expiryBlock}>
            <Text style={styles.caption}>{cvv ? 'CVV' : 'VALID THRU'}</Text>
            <Text style={styles.expiry}>{cvv ? `${method.expiry ?? '--/--'} · ${cvv}` : (method.expiry ?? '--/--')}</Text>
          </View>
        ) : null}
        {card ? <NetworkMark network={method.network} /> : null}
      </View>
    </View>
  );
}

// A small tinted tile with the method's symbol, for rows and pickers.
export function PaymentIcon({ kind, tint, size = 28 }: { kind: PaymentKind; tint: CategoryTint; size?: number }) {
  const palette = tintColors[tint];
  return (
    <View style={[styles.icon, { width: size, height: size, borderRadius: size * 0.3, backgroundColor: palette.background }]}>
      <SymbolView name={KIND_SYMBOLS[kind] as SFSymbol} size={size * 0.55} tintColor={palette.foreground} />
    </View>
  );
}
