import { StyleSheet } from 'react-native';

import { colors, fontSizes, radii, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  content: {
    padding: spacing.xl,
    gap: spacing.md,
    paddingBottom: 48,
  },
  sectionTitle: {
    marginTop: spacing.md,
    paddingHorizontal: spacing.lg,
    fontSize: fontSizes.caption,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: colors.textMuted,
  },
  empty: {
    gap: spacing.sm,
    padding: spacing.xl,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  emptyTitle: {
    fontSize: fontSizes.heading,
    fontWeight: '700',
    color: colors.text,
  },
  emptyText: {
    fontSize: fontSizes.body,
    lineHeight: 21,
    color: colors.textMuted,
  },
  tiles: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 72,
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.accentSoft,
    justifyContent: 'center',
  },
  tilePressed: {
    opacity: 0.7,
  },
  tileText: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.text,
  },
  footnote: {
    paddingHorizontal: spacing.lg,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.textMuted,
  },
  noResults: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    fontSize: fontSizes.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
  dueScroll: {
    marginHorizontal: -spacing.xl,
  },
  dueStrip: {
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
  },
  dueTile: {
    minWidth: 150,
    gap: 2,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
  dueLabel: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.text,
  },
  dueDate: {
    fontSize: fontSizes.small,
    color: colors.textMuted,
  },
  groupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  groupTitle: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: colors.textMuted,
  },
  group: {
    borderRadius: radii.md,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: 60,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  rowPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  rowDivider: {
    position: 'absolute',
    top: 0,
    left: 68,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  miniCard: {
    width: 40,
    height: 26,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniNetwork: {
    position: 'absolute',
    right: 3,
    bottom: 2,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowLabel: {
    fontSize: fontSizes.bodyLarge,
    color: colors.text,
  },
  rowDefault: {
    fontSize: fontSizes.caption,
    color: colors.accent,
  },
  rowSubtitle: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
  },
  chipText: {
    fontSize: fontSizes.small,
    fontWeight: '600',
  },
  lockNote: {
    marginTop: spacing.lg,
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  lockText: {
    flex: 1,
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.textMuted,
  },
});
