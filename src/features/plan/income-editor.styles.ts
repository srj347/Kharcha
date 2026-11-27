import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing } from '@/shared/styles/tokens';

const DAY_SIZE = 40;

export const styles = StyleSheet.create({
  days: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    padding: spacing.md,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  day: {
    width: DAY_SIZE,
    height: DAY_SIZE,
    borderRadius: DAY_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  daySelected: {
    backgroundColor: colors.accent,
  },
  dayText: {
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.body,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  dayTextSelected: {
    color: colors.onAccent,
  },
});
