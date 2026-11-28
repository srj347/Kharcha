import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing } from '@/shared/styles/tokens';

const BAR = 10;

export const styles = StyleSheet.create({
  card: {
    gap: spacing.xs,
    padding: spacing.xl,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  cardOver: {
    borderWidth: 1.5,
    borderColor: colors.danger,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kicker: {
    fontSize: fontSizes.caption,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: colors.textMuted,
  },
  periodChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
  },
  periodText: {
    fontSize: fontSizes.small,
    fontWeight: '600',
    color: colors.textMuted,
  },
  amount: {
    marginTop: spacing.sm,
    fontFamily: fonts.amount,
    fontSize: fontSizes.amountLarge,
    letterSpacing: -1.5,
    color: colors.accent,
    fontVariant: ['tabular-nums'],
  },
  amountOver: {
    color: colors.danger,
  },
  amountUnknown: {
    color: colors.textMuted,
  },
  caption: {
    fontSize: fontSizes.body,
    color: colors.textMuted,
  },
  captionOver: {
    color: colors.danger,
  },
  flow: {
    marginTop: spacing.lg,
    marginHorizontal: -spacing.sm,
  },
  row: {
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
    borderRadius: radii.sm,
  },
  rowPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  label: {
    fontSize: fontSizes.body,
    color: colors.text,
  },
  labelStrong: {
    fontWeight: '700',
  },
  detail: {
    flex: 1,
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  detailAdd: {
    textAlign: 'right',
    fontWeight: '600',
    color: colors.accent,
  },
  spacer: {
    flex: 1,
  },
  value: {
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.body,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  valueStrong: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.bodyLarge,
  },
  track: {
    height: BAR,
    borderRadius: BAR / 2,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  bar: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: BAR / 2,
  },
  rule: {
    height: StyleSheet.hairlineWidth,
    marginHorizontal: spacing.sm,
    marginVertical: spacing.xs,
    backgroundColor: colors.border,
  },
});
