import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, MIN_TOUCH_SIZE, radii, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  content: {
    paddingTop: spacing.lg,
  },
  missing: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  // ── Details (new bill) ──
  details: {
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  noteInput: {
    minHeight: MIN_TOUCH_SIZE,
    fontSize: fontSizes.heading,
    fontWeight: '600',
    color: colors.text,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  pill: {
    height: 36,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
  },
  pillText: {
    flexShrink: 1,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  pillPlaceholder: {
    color: colors.textMuted,
  },
  switchRow: {
    flexDirection: 'row',
  },
  // ── Items ──
  itemRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
    backgroundColor: colors.surface,
  },
  divider: {
    position: 'absolute',
    top: 0,
    left: spacing.lg,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  nameInput: {
    flex: 1,
    minHeight: MIN_TOUCH_SIZE,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  quantityField: {
    width: 44,
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    borderRadius: radii.sm - 4,
    backgroundColor: colors.surfaceMuted,
  },
  times: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  quantityInput: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  amountField: {
    width: 100,
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    borderRadius: radii.sm - 4,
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
    fontVariant: ['tabular-nums'],
    color: colors.text,
  },
  remove: {
    width: 24,
    alignItems: 'center',
  },
  addRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  addChip: {
    flex: 1,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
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
  totalRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  totalLabel: {
    flex: 1,
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.text,
  },
  totalField: {
    width: 130,
    height: 40,
  },
  hint: {
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  // ── Who had what ──
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: 7,
    paddingRight: spacing.lg,
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  chipText: {
    maxWidth: 110,
    fontSize: fontSizes.body,
    fontWeight: '500',
    color: colors.text,
  },
  chipTextSelected: {
    fontWeight: '600',
    color: colors.accent,
  },
  chipIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  meAvatar: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accent,
  },
  meText: {
    fontFamily: fonts.amount,
    letterSpacing: 0.5,
    color: colors.onAccent,
  },
  suggestion: {
    borderStyle: 'dashed',
  },
  assignRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
  },
  assignRowOn: {
    backgroundColor: colors.accentSoft,
  },
  check: {
    width: 24,
    alignItems: 'center',
  },
  faces: {
    flexDirection: 'row',
  },
  face: {
    marginLeft: -6,
    borderWidth: 1.5,
    borderColor: colors.surface,
    borderRadius: 13,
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
  pressed: {
    opacity: 0.7,
  },
  saveButton: {
    marginTop: spacing.sm,
  },
  // ── Bill photo ──
  photoIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoThumb: {
    width: 40,
    height: 52,
    borderRadius: 6,
    backgroundColor: colors.surfaceMuted,
  },
  viewer: {
    flex: 1,
    backgroundColor: '#000000',
  },
  viewerContent: {
    flexGrow: 1,
  },
  viewerImage: {
    flex: 1,
  },
  viewerClose: {
    position: 'absolute',
    right: spacing.lg,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
});
