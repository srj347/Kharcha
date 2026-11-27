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
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  missingText: {
    fontSize: fontSizes.body,
    color: colors.textMuted,
  },
  hero: {
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xl,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  saved: {
    marginTop: spacing.md,
    fontFamily: fonts.amount,
    fontSize: fontSizes.amount,
    letterSpacing: -1,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  of: {
    fontSize: fontSizes.body,
    color: colors.textMuted,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
  },
  chipText: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.textMuted,
  },
  status: {
    marginTop: spacing.xs,
    fontSize: fontSizes.caption,
    color: colors.accent,
    fontWeight: '600',
  },
  statusWarn: {
    color: colors.listening,
  },
  stats: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  stat: {
    flex: 1,
    gap: 2,
    padding: spacing.lg,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  statValue: {
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.bodyLarge,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  primary: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.accent,
  },
  primaryPressed: {
    opacity: 0.85,
  },
  primaryText: {
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: colors.onAccent,
  },
  linkRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  linkText: {
    flex: 1,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  secondary: {
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  secondaryText: {
    fontSize: fontSizes.bodyLarge,
    color: colors.accent,
  },
  footnote: {
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.small,
    lineHeight: 17,
    color: colors.textMuted,
  },
});
