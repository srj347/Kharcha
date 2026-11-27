import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  card: {
    gap: spacing.lg,
    padding: spacing.lg,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  detail: {
    gap: 2,
  },
  detailTitle: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.textMuted,
  },
  detailAmount: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.heading + 4,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  detailLine: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  chart: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  column: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  track: {
    width: '100%',
    height: 132,
    justifyContent: 'flex-end',
    padding: 3,
    borderRadius: 10,
    borderCurve: 'continuous',
    backgroundColor: colors.surfaceMuted,
  },
  trackSelected: {
    borderWidth: 1.5,
    borderColor: colors.text,
    padding: 1.5,
  },
  stack: {
    gap: 2,
    borderRadius: 7,
    overflow: 'hidden',
  },
  part: {
    width: '100%',
  },
  faded: {
    opacity: 0.45,
  },
  overCap: {
    height: 4,
    backgroundColor: colors.danger,
  },
  monthLabel: {
    fontSize: fontSizes.small,
    fontWeight: '600',
    color: colors.textMuted,
  },
  monthSelected: {
    color: colors.text,
  },
  leftLabel: {
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.small,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  leftOver: {
    color: colors.danger,
  },
  key: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  keyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  keyDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  keyText: {
    fontSize: fontSizes.small,
    color: colors.textMuted,
  },
  footnote: {
    fontSize: fontSizes.small,
    lineHeight: 17,
    color: colors.textMuted,
  },
});
