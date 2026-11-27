import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, MIN_TOUCH_SIZE, radii, spacing } from '@/shared/styles/tokens';

import { WHATSAPP_GREEN } from './whatsapp-icon.component';

export const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
    gap: spacing.md,
    paddingBottom: 60,
  },
  missing: {
    padding: spacing.xl,
    fontSize: fontSizes.body,
    color: colors.textMuted,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.xs,
  },
  cardHint: {
    flex: 1,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.textMuted,
  },
  warning: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
  warningText: {
    flex: 1,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.text,
  },
  roundButton: {
    width: MIN_TOUCH_SIZE,
    height: MIN_TOUCH_SIZE,
    borderRadius: MIN_TOUCH_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  whatsappButton: {
    backgroundColor: WHATSAPP_GREEN,
  },
  moreButton: {
    backgroundColor: colors.accentSoft,
  },
  pressed: {
    opacity: 0.7,
  },
  group: {
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  fieldRow: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  fieldDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  fieldPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  fieldText: {
    flex: 1,
    gap: 2,
  },
  fieldLabel: {
    fontSize: fontSizes.small,
    color: colors.textMuted,
  },
  fieldValue: {
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.bodyLarge,
    color: colors.text,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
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
  sectionTitle: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: colors.textMuted,
  },
  fieldMuted: {
    color: colors.textMuted,
  },
  billing: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  billTile: {
    flex: 1,
    gap: 2,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  billLabel: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  billDate: {
    fontSize: fontSizes.heading,
    fontWeight: '600',
    color: colors.text,
  },
  perkGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -spacing.xs,
  },
  perkCell: {
    width: '33.333%',
    padding: spacing.xs,
  },
  perkTile: {
    minHeight: 92,
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
  perkAdd: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: 'transparent',
  },
  perkHeadline: {
    fontFamily: fonts.amount,
    fontSize: 24,
    color: colors.text,
  },
  perkDetail: {
    fontSize: fontSizes.small,
    lineHeight: 16,
    color: colors.textMuted,
  },
  offerHeadline: {
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: colors.text,
  },
  offerEnded: {
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  offerChip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: colors.surfaceMuted,
  },
  offerChipText: {
    fontSize: fontSizes.small,
    fontWeight: '600',
    color: colors.textMuted,
  },
  paidButton: {
    minHeight: MIN_TOUCH_SIZE,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.accentSoft,
  },
  paidButtonText: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.accent,
  },
  addOfferText: {
    flex: 1,
    fontSize: fontSizes.bodyLarge,
    color: colors.accent,
  },
  noteInput: {
    minHeight: 88,
    padding: spacing.lg,
    paddingTop: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    fontSize: fontSizes.body,
    lineHeight: 21,
    color: colors.text,
    textAlignVertical: 'top',
  },
  attachments: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -spacing.xs,
  },
  attachmentCell: {
    width: '33.33%',
    padding: spacing.xs,
  },
  attachment: {
    aspectRatio: 1,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  attachmentCover: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  attachmentImage: {
    width: '100%',
    height: '100%',
  },
  document: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    padding: spacing.sm,
  },
  documentName: {
    textAlign: 'center',
    fontSize: fontSizes.small,
    color: colors.text,
  },
  addAttachment: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.border,
    backgroundColor: 'transparent',
    minHeight: MIN_TOUCH_SIZE,
  },
  addText: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.accent,
  },
  footnote: {
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.textMuted,
  },
  usage: {
    marginTop: spacing.lg,
    textAlign: 'center',
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  deleteButton: {
    minHeight: 52,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: {
    fontSize: fontSizes.bodyLarge,
    color: colors.danger,
  },
});
