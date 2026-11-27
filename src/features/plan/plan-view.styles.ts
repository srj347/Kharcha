import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  view: {
    gap: spacing.md,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
    paddingHorizontal: spacing.xs,
  },
  sectionTitle: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: colors.textMuted,
  },
  sectionDetail: {
    flex: 1,
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  sectionAdd: {
    marginLeft: 'auto',
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  group: {
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  listRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  doneRow: {
    minHeight: 48,
    opacity: 0.75,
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
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: colors.text,
  },
  rowMeta: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  rowAmount: {
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.body,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  income: {
    color: colors.accent,
  },
  warning: {
    color: colors.listening,
  },
  loanLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: 4,
  },
  loanTrack: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  loanFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.accent,
  },
  loanText: {
    fontSize: fontSizes.small,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  futureCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  setup: {
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  setupTitle: {
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.textMuted,
  },
  step: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm,
  },
  stepCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepDone: {
    backgroundColor: colors.accent,
  },
  stepNumber: {
    fontSize: fontSizes.caption,
    fontWeight: '700',
    color: colors.accent,
  },
  stepText: {
    flex: 1,
    gap: 1,
  },
  stepTitle: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.text,
  },
  stepTitleDone: {
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  stepHint: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  templates: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  template: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  templateText: {
    fontSize: fontSizes.body,
    color: colors.text,
  },
  empty: {
    gap: spacing.lg,
    paddingTop: spacing.lg,
  },
  emptyBadge: {
    width: 64,
    height: 64,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  emptyTitle: {
    fontSize: fontSizes.title - 4,
    fontWeight: '700',
    letterSpacing: -0.4,
    color: colors.text,
  },
  emptyText: {
    fontSize: fontSizes.body,
    lineHeight: 22,
    color: colors.textMuted,
  },
});
