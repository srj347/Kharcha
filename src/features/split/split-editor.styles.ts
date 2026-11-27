import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, MIN_TOUCH_SIZE, radii, spacing } from '@/shared/styles/tokens';

const SEGMENT_HEIGHT = 40;
const SEGMENT_PAD = 3;

export const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.lg,
  },
  missing: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  segment: {
    height: SEGMENT_HEIGHT,
    flexDirection: 'row',
    padding: SEGMENT_PAD,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    backgroundColor: colors.surfaceMuted,
  },
  segmentThumb: {
    position: 'absolute',
    top: SEGMENT_PAD,
    bottom: SEGMENT_PAD,
    width: '50%',
    borderRadius: radii.sm - SEGMENT_PAD,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
    boxShadow: '0 1px 3px rgba(0, 0, 0, 0.12)',
  },
  thumbLeft: {
    left: SEGMENT_PAD,
  },
  thumbRight: {
    left: '50%',
  },
  segmentOption: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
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
  name: {
    flex: 1,
  },
  amountField: {
    minWidth: 96,
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm - 2,
    backgroundColor: colors.surfaceMuted,
  },
  rupee: {
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.body,
    color: colors.textMuted,
  },
  amountInput: {
    flex: 1,
    paddingLeft: 2,
    textAlign: 'right',
    fontFamily: fonts.amount,
    fontSize: fontSizes.bodyLarge,
    color: colors.text,
  },
  meAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  meText: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.small,
    letterSpacing: 0.5,
    color: colors.onAccent,
  },
  addRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  addChip: {
    flex: 1,
    height: MIN_TOUCH_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
  },
  addChipPrimary: {
    backgroundColor: colors.accent,
  },
  addChipText: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.accent,
  },
  addChipPrimaryText: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.onAccent,
  },
  chipPressed: {
    opacity: 0.7,
    transform: [{ scale: 0.98 }],
  },
  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  personChip: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: 7,
    paddingRight: spacing.lg,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  personChipText: {
    maxWidth: 120,
    fontSize: fontSizes.body,
    fontWeight: '500',
    color: colors.text,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  statusText: {
    flex: 1,
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  statusTextError: {
    color: colors.danger,
  },
  saveButton: {
    marginTop: spacing.sm,
  },
});
