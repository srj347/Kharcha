import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing, tintColors } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  card: {
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 64,
    backgroundColor: colors.border,
  },
  dateBlock: {
    width: 36,
    alignItems: 'center',
    paddingVertical: 3,
    borderRadius: 10,
  },
  dateToday: {
    backgroundColor: colors.accent,
  },
  dateDay: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.bodyLarge,
    lineHeight: 20,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  dateMonth: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: colors.textMuted,
  },
  dateTodayText: {
    color: colors.onAccent,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.text,
  },
  meta: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  right: {
    alignItems: 'flex-end',
    gap: 4,
  },
  amount: {
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.body,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  amountIncome: {
    color: colors.accent,
  },
  amountMuted: {
    color: colors.textMuted,
  },
  amountStruck: {
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  actionPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  actionText: {
    fontSize: fontSizes.small,
    fontWeight: '700',
    color: colors.onAccent,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
  },
  statusPaid: {
    backgroundColor: tintColors.green.background,
  },
  statusSoon: {
    backgroundColor: tintColors.orange.background,
  },
  statusText: {
    fontSize: fontSizes.small,
    fontWeight: '600',
    color: colors.textMuted,
  },
  statusPaidText: {
    color: tintColors.green.foreground,
  },
  statusSoonText: {
    color: tintColors.orange.foreground,
  },
  more: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  moreText: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.accent,
  },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  emptyText: {
    flex: 1,
    fontSize: fontSizes.body,
    color: colors.textMuted,
  },
});
