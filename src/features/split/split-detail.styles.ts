import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.lg,
  },
  missing: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    gap: spacing.xs,
    padding: spacing.xl,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  total: {
    marginTop: spacing.md,
    fontFamily: fonts.amount,
    fontSize: fontSizes.amount,
    letterSpacing: -1.5,
    color: colors.text,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginTop: spacing.md,
  },
  progressText: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.text,
  },
  settledText: {
    color: colors.accent,
  },
  checkSpace: {
    width: 26,
  },
  paidName: {
    color: colors.textMuted,
  },
  meAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  meText: {
    fontFamily: fonts.amount,
    fontSize: 11,
    letterSpacing: 0.5,
    color: colors.onAccent,
  },
  hint: {
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  shareButton: {
    marginTop: spacing.md,
  },
  pressed: {
    opacity: 0.7,
  },
});
