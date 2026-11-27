import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  title: {
    paddingBottom: spacing.xs,
    fontSize: fontSizes.title,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: colors.text,
  },
  hero: {
    padding: spacing.xl,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    backgroundColor: colors.accent,
  },
  heroLabel: {
    fontSize: fontSizes.small,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: colors.onAccent,
    opacity: 0.75,
  },
  heroAmount: {
    marginTop: spacing.xs,
    fontFamily: fonts.amount,
    fontSize: fontSizes.amountLarge - 8,
    letterSpacing: -2,
    color: colors.onAccent,
  },
  heroSubtitle: {
    fontSize: fontSizes.body,
    color: colors.onAccent,
    opacity: 0.85,
  },
  collect: {
    marginTop: spacing.lg,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
  },
  collectText: {
    flex: 1,
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.onAccent,
  },
  pressed: {
    opacity: 0.7,
  },
  groupGap: {
    marginTop: spacing.sm,
  },
  splitRight: {
    alignItems: 'flex-end',
    gap: 2,
  },
  settledTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
  },
  settledText: {
    fontSize: fontSizes.small,
    fontWeight: '600',
    color: colors.accent,
  },
  splitPill: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
  },
  splitPillText: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.accent,
  },
  empty: {
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.xl,
    paddingBottom: spacing.sm,
  },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  emptyTitle: {
    fontSize: fontSizes.heading,
    fontWeight: '600',
    color: colors.text,
  },
  emptyText: {
    paddingHorizontal: spacing.lg,
    fontSize: fontSizes.body,
    lineHeight: 21,
    textAlign: 'center',
    color: colors.textMuted,
  },
});
