import type { ComponentRef, Ref } from 'react';
import { Text, View } from 'react-native';

import { formatINR } from '@/shared/utils/money';

import { QrCode } from './qr-code.component';
import { CARD_INK, CARD_PAPER, styles } from './share-card.styles';
import { buildUpiLink, type Payee, type ShareModel } from './split-format';

const QR_SIZE = 184;

interface ShareCardProps {
  model: ShareModel;
  payee: Payee | null;
  ref?: Ref<ComponentRef<typeof View>>;
}

// The image that is shared. It has fixed colours (not light or dark mode)
// and a square, solid background: chat apps turn a transparent corner black.
export function ShareCard({ model, payee, ref }: ShareCardProps) {
  return (
    <View ref={ref} collapsable={false} style={styles.canvas}>
      <View style={styles.card}>
        <View style={styles.topRow}>
          <Text style={styles.kicker}>{model.kicker.toUpperCase()}</Text>
          <View style={styles.brand}>
            <View style={styles.brandDot} />
            <Text style={styles.brandText}>Kharcha</Text>
          </View>
        </View>
        <Text style={styles.amount} adjustsFontSizeToFit numberOfLines={1}>
          {formatINR(model.amountPaise)}
        </Text>
        <Text style={styles.title} numberOfLines={2}>
          {model.title}
        </Text>
        <Text style={styles.summary}>{model.summary}</Text>

        {model.lines.length > 0 ? (
          <View style={styles.lines}>
            {model.lines.map((line, index) => (
              <View key={`${line.label}-${index}`} style={styles.line}>
                <View style={styles.lineText}>
                  <Text style={[styles.lineLabel, line.paid && styles.linePaid]} numberOfLines={1}>
                    {line.label}
                  </Text>
                  {line.detail ? (
                    <Text style={styles.lineDetail} numberOfLines={1}>
                      {line.detail}
                    </Text>
                  ) : null}
                </View>
                {line.paid ? <Text style={styles.paidTag}>{line.label === 'Me' ? 'MINE' : 'PAID'}</Text> : null}
                <Text style={[styles.lineAmount, line.paid && styles.linePaid]}>{formatINR(line.amountPaise)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {payee ? (
          <View style={styles.pay}>
            <View style={styles.qrTile}>
              <QrCode value={buildUpiLink(payee, model.qrAmountPaise, model.title)} size={QR_SIZE} color={CARD_INK} background={CARD_PAPER} />
            </View>
            <Text style={styles.payTo}>{payee.name ? `Pay ${payee.name}` : 'Pay by UPI'}</Text>
            <Text style={styles.upiId}>{payee.upiId}</Text>
            <Text style={styles.scanHint}>
              {model.qrAmountPaise !== null ? `Scan with any UPI app · ${formatINR(model.qrAmountPaise)} is filled in` : 'Scan with any UPI app'}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
