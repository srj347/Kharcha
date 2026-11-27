import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, MIN_TOUCH_SIZE, radii, spacing } from '@/shared/styles/tokens';

const ICON_CELL = 46;

export const styles = StyleSheet.create({
  scroll: {
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.xl,
    gap: spacing.md,
    paddingBottom: 60,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  nameInput: {
    flex: 1,
    height: MIN_TOUCH_SIZE,
    fontSize: fontSizes.heading,
    fontWeight: '600',
    color: colors.text,
  },
  label: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: colors.textMuted,
  },
  hint: {
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.textMuted,
  },
  error: {
    color: colors.danger,
  },
  amountCard: {
    gap: 2,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  amountLabel: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.textMuted,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  amountSymbol: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.amount - 8,
    color: colors.textMuted,
  },
  amountInput: {
    flex: 1,
    minHeight: 56,
    fontFamily: fonts.amount,
    fontSize: fontSizes.amount - 4,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  chipsScroll: {
    marginHorizontal: -spacing.xl,
    flexGrow: 0,
  },
  chipsRow: {
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  chipText: {
    fontSize: fontSizes.body,
    color: colors.text,
  },
  chipTextActive: {
    fontWeight: '600',
    color: colors.onAccent,
  },
  group: {
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  divider: {
    position: 'absolute',
    top: 0,
    left: spacing.lg,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  textRow: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
  },
  rowLabel: {
    width: 116,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  rowInput: {
    flex: 1,
    minHeight: 48,
    fontSize: fontSizes.body,
    color: colors.text,
    textAlign: 'right',
  },
  rowSuffix: {
    fontSize: fontSizes.body,
    color: colors.textMuted,
  },
  switchRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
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
  tints: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  tint: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tintSelected: {
    borderWidth: 3,
    borderColor: colors.surface,
  },
  icons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  iconCell: {
    width: ICON_CELL,
    height: ICON_CELL,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.accentSoft,
  },
  planText: {
    flex: 1,
    gap: 2,
  },
  planTitle: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.heading,
    color: colors.accent,
  },
  planHint: {
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.text,
  },
  detailsRow: {
    marginTop: spacing.sm,
    minHeight: 52,
  },
  detailsToggle: {
    flex: 1,
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: colors.text,
  },
  actions: {
    marginTop: spacing.xl,
    gap: spacing.md,
  },
  actionButton: {
    minHeight: 52,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  actionText: {
    fontSize: fontSizes.bodyLarge,
    color: colors.accent,
  },
  dangerText: {
    color: colors.danger,
  },
});
