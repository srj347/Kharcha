import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.sm,
  },
  missing: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingBottom: spacing.md,
  },
  name: {
    marginTop: spacing.sm,
    fontSize: fontSizes.heading,
    fontWeight: '600',
    color: colors.text,
  },
  owed: {
    marginTop: spacing.md,
    fontFamily: fonts.amount,
    fontSize: fontSizes.amount,
    letterSpacing: -1.5,
    color: colors.text,
  },
  owedZero: {
    fontSize: fontSizes.heading,
    color: colors.accent,
  },
  paidText: {
    color: colors.textMuted,
  },
  pressed: {
    opacity: 0.7,
  },
});
