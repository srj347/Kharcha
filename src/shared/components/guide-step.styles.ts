import { StyleSheet } from 'react-native';

import { colors, fontSizes, radii, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  keyCard: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  number: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyNumber: {
    backgroundColor: colors.accent,
  },
  numberText: {
    fontSize: fontSizes.caption,
    fontWeight: '700',
    color: colors.accent,
  },
  keyNumberText: {
    color: colors.onAccent,
  },
  body: {
    flex: 1,
    gap: spacing.xs,
  },
  keyLabel: {
    fontSize: fontSizes.caption,
    fontWeight: '700',
    letterSpacing: 0.3,
    color: colors.accent,
  },
  text: {
    fontSize: fontSizes.body,
    lineHeight: 21,
    color: colors.text,
  },
  bold: {
    fontWeight: '600',
  },
});
