import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, MIN_TOUCH_SIZE, radii, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  scroll: {
    backgroundColor: colors.background,
  },
  container: {
    paddingTop: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  headerButton: {
    minWidth: 64,
    minHeight: MIN_TOUCH_SIZE,
    justifyContent: 'center',
  },
  closeButton: {
    alignItems: 'flex-end',
    paddingRight: spacing.xs,
  },
  title: {
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: colors.text,
  },
  deleteText: {
    fontSize: fontSizes.body,
    color: colors.danger,
    paddingLeft: spacing.xs,
  },
  skipText: {
    fontSize: fontSizes.body,
    color: colors.textMuted,
    paddingLeft: spacing.xs,
  },
  heard: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.xxl,
    textAlign: 'center',
    fontSize: fontSizes.body,
    color: colors.textMuted,
  },
  amountRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-start',
    gap: spacing.xs,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.md,
  },
  currency: {
    fontFamily: fonts.amountMedium,
    fontSize: 28,
    color: colors.textMuted,
    marginTop: 12,
  },
  amount: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.amountLarge,
    letterSpacing: -2,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  amountEmpty: {
    color: colors.textMuted,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.md,
  },
  noteInput: {
    flex: 1,
    height: MIN_TOUCH_SIZE,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  datePill: {
    height: MIN_TOUCH_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
  dateText: {
    fontSize: fontSizes.body,
    color: colors.text,
  },
  pillRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    marginTop: spacing.sm,
  },
  // An icon-only Split pill keeps the row on one line.
  splitPill: {
    flexShrink: 0,
    minWidth: MIN_TOUCH_SIZE,
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  splitPillSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  activityPill: {
    flexShrink: 1,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  activityPillSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  pillText: {
    flexShrink: 1,
  },
  activityPlaceholder: {
    color: colors.textMuted,
  },
  chips: {
    marginTop: spacing.md,
  },
  keypad: {
    marginTop: spacing.lg,
    paddingHorizontal: spacing.xl,
  },
  // Takes the keypad's place for a bill: its total comes from the items.
  billButton: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
    marginHorizontal: spacing.xl,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.accentSoft,
  },
  billButtonPressed: {
    opacity: 0.7,
  },
  billButtonText: {
    flex: 1,
    fontSize: fontSizes.body,
    fontWeight: '500',
    color: colors.text,
  },
  billButtonAction: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.accent,
  },
  saveButton: {
    marginTop: spacing.lg,
    marginHorizontal: spacing.xl,
    height: 56,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.4,
  },
  saveText: {
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: colors.onAccent,
  },
});
