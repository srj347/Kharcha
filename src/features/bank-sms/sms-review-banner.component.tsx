import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { listSmsReviews } from '@/db/sms-reviews.repo';
import { TransactionSource, type SmsReview } from '@/db/types';
import { useDbQuery } from '@/db/use-db-query.hook';
import { colors } from '@/shared/styles/tokens';

import { styles } from './sms-review-banner.styles';

function openReview(review: SmsReview) {
  router.push({
    pathname: '/entry',
    params: {
      reviewId: review.id,
      amountPaise: review.amountPaise === null ? undefined : String(review.amountPaise),
      categoryId: review.categoryId ?? undefined,
      paymentMethodId: review.paymentMethodId ?? '',
      note: review.note,
      rawText: review.rawText,
      source: TransactionSource.Sms,
      occurredAt: String(review.receivedAt),
    },
  });
}

// Bank SMS the model could not read clearly. Tapping opens the oldest one on
// the confirm card; the count goes down as each one is saved or skipped.
export function SmsReviewBanner() {
  const reviews = useDbQuery(() => listSmsReviews(), 'sms-reviews');
  const [first] = reviews;
  if (!first) return null;

  const label = reviews.length === 1 ? '1 bank SMS to check' : `${reviews.length} bank SMS to check`;

  function handlePress() {
    if (first) openReview(first);
  }

  return (
    <Pressable accessibilityRole="button" accessibilityHint="Opens the oldest one" onPress={handlePress} style={styles.banner}>
      <View style={styles.icon}>
        <SymbolView name="text.bubble" size={18} tintColor={colors.accent} />
      </View>
      <Text style={styles.label}>{label}</Text>
      <SymbolView name="chevron.right" size={13} weight="semibold" tintColor={colors.textMuted} />
    </Pressable>
  );
}
