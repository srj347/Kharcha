import { StyleSheet } from 'react-native';

import { colors, fontSizes, radii, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.lg,
  },
  missing: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The on-screen preview has round corners; the captured image stays square.
  preview: {
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  payeeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
    minHeight: 36,
  },
  payeeText: {
    flex: 1,
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  payeeChange: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.accent,
  },
  noPayee: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  actions: {
    gap: spacing.xs,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
  },
  textOnly: {
    fontSize: fontSizes.body,
    fontWeight: '500',
    color: colors.accent,
  },
  pressed: {
    opacity: 0.7,
  },
});
