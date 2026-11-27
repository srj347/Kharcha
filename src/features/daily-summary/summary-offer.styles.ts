import { StyleSheet } from 'react-native';

import { colors, fontSizes, MIN_TOUCH_SIZE, radii, spacing } from '@/shared/styles/tokens';

const ICON_SIZE = 38;

export const styles = StyleSheet.create({
  card: {
    gap: spacing.sm,
    padding: spacing.sm,
    marginBottom: spacing.md,
    borderRadius: radii.lg,
    backgroundColor: colors.accentSoft,
  },
  // Drawn like an iOS notification banner.
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  icon: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    borderRadius: 9,
  },
  previewText: {
    flex: 1,
    gap: 1,
  },
  previewTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  appName: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: colors.textMuted,
  },
  previewTime: {
    fontSize: 11,
    color: colors.textMuted,
  },
  previewTitle: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.text,
  },
  previewBody: {
    fontSize: fontSizes.caption,
    lineHeight: 17,
    color: colors.text,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingLeft: spacing.sm,
  },
  pitch: {
    flex: 1,
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  textButton: {
    minHeight: MIN_TOUCH_SIZE,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  textButtonLabel: {
    fontSize: fontSizes.body,
    fontWeight: '500',
    color: colors.accent,
  },
  button: {
    minHeight: MIN_TOUCH_SIZE,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  buttonPressed: {
    opacity: 0.8,
    transform: [{ scale: 0.97 }],
  },
  buttonText: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.onAccent,
  },
});
