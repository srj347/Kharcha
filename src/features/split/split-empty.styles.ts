import { StyleSheet } from 'react-native';

import { colors, fonts, fontSizes, radii, spacing } from '@/shared/styles/tokens';

const PANEL_HEIGHT = 104;

export const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.sm,
  },
  title: {
    fontSize: fontSizes.heading,
    fontWeight: '600',
    textAlign: 'center',
    color: colors.text,
  },
  flow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  step: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
  },
  panel: {
    alignSelf: 'stretch',
    height: PANEL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: radii.sm,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  arrow: {
    width: 18,
    height: PANEL_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.textMuted,
  },
  billName: {
    fontSize: fontSizes.small,
    color: colors.textMuted,
  },
  billAmount: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.body,
    color: colors.text,
  },
  shares: {
    gap: 5,
  },
  share: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  shareAmount: {
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.caption,
    color: colors.text,
  },
  paidBadge: {
    position: 'absolute',
    right: -6,
    bottom: -6,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.accent,
  },
  qrAmount: {
    fontFamily: fonts.amount,
    fontSize: fontSizes.caption,
    color: colors.accent,
  },
});
