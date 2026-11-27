import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, MIN_TOUCH_SIZE, radii, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  scroll: {
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.xl,
    gap: spacing.lg,
    paddingBottom: 60,
  },
  segments: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceMuted,
  },
  segment: {
    flex: 1,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  segmentSelected: {
    backgroundColor: colors.surface,
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.12)',
  },
  segmentText: {
    fontSize: fontSizes.body,
    fontWeight: '500',
    color: colors.textMuted,
  },
  segmentTextSelected: {
    fontWeight: '600',
    color: colors.text,
  },
  chips: {
    gap: spacing.sm,
    paddingRight: spacing.xl,
  },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipText: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.text,
  },
  chipTextSelected: {
    color: '#FFFFFF',
  },
  form: {
    gap: spacing.md,
  },
  fieldBlock: {
    flex: 1,
    gap: spacing.xs,
  },
  fieldPair: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  fieldError: {
    borderColor: colors.danger,
  },
  fieldInner: {
    flex: 1,
  },
  fieldLabel: {
    fontSize: fontSizes.small,
    color: colors.textMuted,
  },
  input: {
    minHeight: 36,
    fontSize: fontSizes.bodyLarge,
    color: colors.text,
  },
  numberInput: {
    fontFamily: fonts.amountMedium,
    letterSpacing: 0.5,
  },
  errorText: {
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    color: colors.danger,
  },
  hint: {
    marginTop: -spacing.xs,
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.textMuted,
  },
  sectionLabel: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: colors.textMuted,
  },
  networks: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  networkChip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  networkChipSelected: {
    backgroundColor: colors.accent,
  },
  networkChipText: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.text,
  },
  networkChipTextSelected: {
    color: colors.onAccent,
  },
  tints: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  tint: {
    width: MIN_TOUCH_SIZE,
    height: MIN_TOUCH_SIZE,
    borderRadius: MIN_TOUCH_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tintSelected: {
    borderWidth: 3,
    borderColor: colors.surface,
  },
  switchRow: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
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
  lockNote: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  lockText: {
    flex: 1,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.textMuted,
  },
});
