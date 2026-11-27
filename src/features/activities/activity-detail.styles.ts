import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  scroll: {
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.xl,
    gap: spacing.md,
    paddingBottom: 60,
  },
  missing: {
    flex: 1,
    padding: spacing.xxl,
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  missingText: {
    fontSize: fontSizes.body,
    textAlign: 'center',
    color: colors.textMuted,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
  },
  total: {
    marginTop: spacing.sm,
    fontFamily: fonts.amount,
    fontSize: 48,
    letterSpacing: -1.5,
    color: colors.text,
  },
  meta: {
    fontSize: fontSizes.body,
    color: colors.textMuted,
  },
  card: {
    gap: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    padding: spacing.lg,
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  fill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.accent,
  },
  fillOver: {
    backgroundColor: colors.danger,
  },
  budgetLabel: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  budgetOver: {
    color: colors.danger,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  switchText: {
    flex: 1,
    gap: 2,
  },
  switchLabel: {
    fontSize: fontSizes.bodyLarge,
    color: colors.text,
  },
  switchHint: {
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.textMuted,
  },
  sectionTitle: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: colors.textMuted,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    marginHorizontal: -spacing.sm,
    borderRadius: radii.sm,
  },
  categoryRowSelected: {
    backgroundColor: colors.accentSoft,
  },
  categoryBody: {
    flex: 1,
    gap: 6,
  },
  categoryLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  categoryName: {
    fontSize: fontSizes.body,
    fontWeight: '500',
    color: colors.text,
  },
  categoryAmount: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.body,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  categoryPercent: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  showAll: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.accent,
    paddingHorizontal: spacing.xs,
  },
  emptyText: {
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.body,
    lineHeight: 21,
    color: colors.textMuted,
  },
  list: {
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 68,
    backgroundColor: colors.border,
  },
});
