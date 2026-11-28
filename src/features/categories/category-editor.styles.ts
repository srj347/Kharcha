import { StyleSheet } from 'react-native';

import { colors, fontSizes, MIN_TOUCH_SIZE, radii, spacing } from '@/shared/styles/tokens';

const ICON_CELL = 48;

export const styles = StyleSheet.create({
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
  sectionHint: {
    marginTop: -spacing.xs,
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.textMuted,
  },
  field: {
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  fieldHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  fieldTitle: {
    flex: 1,
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.text,
  },
  fieldMeta: {
    fontSize: fontSizes.small,
    color: colors.textMuted,
    fontVariant: ['tabular-nums'],
  },
  fieldHint: {
    marginTop: spacing.xs,
    paddingHorizontal: spacing.lg,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.textMuted,
  },
  fieldInput: {
    minHeight: 48,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.lg,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  // Several lines: what belongs here and what does not.
  descriptionInput: {
    minHeight: 88,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    textAlignVertical: 'top',
  },
  keywordBody: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  keywordChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  keywordChip: {
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.accentSoft,
  },
  // A keyword after the 12th: saved, but the AI does not read it.
  keywordChipUnused: {
    backgroundColor: colors.surfaceMuted,
  },
  keywordChipText: {
    flexShrink: 1,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  keywordChipTextUnused: {
    color: colors.textMuted,
  },
  keywordRemovePressed: {
    opacity: 0.5,
  },
  keywordInputRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
  },
  keywordInput: {
    flex: 1,
    minHeight: 44,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  keywordAddButton: {
    minHeight: 32,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  keywordAddHidden: {
    opacity: 0,
  },
  keywordAddText: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.onAccent,
  },
  keywordFull: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.textMuted,
  },
  rulesTip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.xs,
  },
  rulesTipText: {
    flex: 1,
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  rulesTipLink: {
    fontWeight: '600',
    color: colors.accent,
  },
  removeButton: {
    marginTop: spacing.xl,
    minHeight: 52,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: {
    fontSize: fontSizes.bodyLarge,
    color: colors.danger,
  },
});
