import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing, tintColors } from '@/shared/styles/tokens';

// The drawn trip is a picture: its text grows only a little with large text.
export const MOCK_FONT_SCALE = 1.2;

// Centre of the 40 point trip icon, so the line under it starts there.
const TRIP_ICON_CENTRE = 19;

export const styles = StyleSheet.create({
  root: {
    alignSelf: 'stretch',
    gap: spacing.md,
  },
  card: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  tripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  tripText: {
    flex: 1,
    gap: 2,
  },
  eyebrow: {
    fontSize: fontSizes.small,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: tintColors.blue.foreground,
  },
  tripName: {
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: colors.text,
  },
  tripTotal: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.bodyLarge,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  // A line from the trip icon down past its expenses: they belong to it.
  expenses: {
    gap: spacing.sm,
    marginLeft: TRIP_ICON_CENTRE,
    paddingLeft: spacing.lg,
    borderLeftWidth: 2,
    borderLeftColor: tintColors.blue.foreground,
  },
  expenseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  expenseNote: {
    flex: 1,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.pill,
  },
  chipText: {
    fontSize: fontSizes.small,
    fontWeight: '600',
  },
  expenseAmount: {
    minWidth: 56,
    textAlign: 'right',
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.body,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  group: {
    gap: spacing.md,
    padding: spacing.lg,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  lineText: {
    flex: 1,
    fontSize: fontSizes.body,
    lineHeight: 21,
    color: colors.textMuted,
  },
  bold: {
    fontWeight: '600',
    color: colors.text,
  },
  note: {
    fontSize: fontSizes.caption,
    lineHeight: 18,
    color: colors.textMuted,
  },
  wayIcon: {
    width: 28,
    height: 28,
    borderRadius: 28 * 0.3,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
  sectionTitle: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xs,
    fontSize: fontSizes.caption,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: colors.textMuted,
  },
});
