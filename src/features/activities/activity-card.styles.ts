import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  cardOngoing: {
    borderColor: colors.accent,
  },
  cardDone: {
    opacity: 0.7,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  name: {
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: colors.text,
  },
  meta: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  total: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.bodyLarge,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  budget: {
    gap: 6,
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
  ongoing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
  },
  ongoingText: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.accent,
  },
});
