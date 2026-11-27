import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, MIN_TOUCH_SIZE, radii, spacing } from '@/shared/styles/tokens';

// Pieces that every split screen shares: grouped lists, section titles,
// buttons and the expense summary at the top.
export const common = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxxl,
    gap: spacing.md,
  },
  sectionTitle: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: colors.textMuted,
  },
  group: {
    borderRadius: radii.md,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  rowPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  divider: {
    position: 'absolute',
    top: 0,
    left: 68,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowTitle: {
    fontSize: fontSizes.body,
    fontWeight: '500',
    color: colors.text,
  },
  rowMeta: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  rowAmount: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.bodyLarge,
    fontVariant: ['tabular-nums'],
    color: colors.text,
  },
  mutedAmount: {
    color: colors.textMuted,
  },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  primaryButton: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.accent,
  },
  primaryText: {
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: colors.onAccent,
  },
  secondaryButton: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.accentSoft,
  },
  secondaryText: {
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: colors.accent,
  },
  textButton: {
    minHeight: MIN_TOUCH_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: {
    fontSize: fontSizes.body,
    color: colors.danger,
  },
  disabled: {
    opacity: 0.4,
  },
  expense: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  expenseAmount: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.heading,
    fontVariant: ['tabular-nums'],
    color: colors.text,
  },
  progressTrack: {
    height: 4,
    marginTop: 6,
    borderRadius: 2,
    overflow: 'hidden',
    backgroundColor: colors.surfaceMuted,
  },
  progressFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.accent,
  },
});
