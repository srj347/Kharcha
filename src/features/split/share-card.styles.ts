import { StyleSheet } from 'react-native';

import { fonts, fontSizes, radii, spacing } from '@/shared/styles/tokens';

// Fixed colours: the image looks the same in light and dark mode, like the
// payment card faces.
export const CARD_INK = '#15171A';
export const CARD_PAPER = '#FFFFFF';
const CANVAS = '#E3EFE9';
const MUTED = '#60656D';
const ACCENT = '#1E6B52';
const LINE = '#E4E4DE';

export const styles = StyleSheet.create({
  canvas: {
    padding: spacing.lg,
    backgroundColor: CANVAS,
  },
  card: {
    padding: spacing.xxl,
    borderRadius: 28,
    backgroundColor: CARD_PAPER,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kicker: {
    fontSize: fontSizes.small,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: MUTED,
  },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: ACCENT,
  },
  brandText: {
    fontSize: fontSizes.small,
    fontWeight: '600',
    color: ACCENT,
  },
  amount: {
    marginTop: spacing.sm,
    fontFamily: fonts.amount,
    fontSize: 52,
    letterSpacing: -1.5,
    color: CARD_INK,
  },
  title: {
    marginTop: spacing.xs,
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: CARD_INK,
  },
  summary: {
    marginTop: 2,
    fontSize: fontSizes.caption,
    color: MUTED,
  },
  lines: {
    marginTop: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: LINE,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 7,
  },
  lineText: {
    flex: 1,
  },
  lineLabel: {
    fontSize: fontSizes.body,
    fontWeight: '500',
    color: CARD_INK,
  },
  lineDetail: {
    fontSize: fontSizes.small,
    color: MUTED,
  },
  lineAmount: {
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.body,
    color: CARD_INK,
  },
  linePaid: {
    color: MUTED,
  },
  paidTag: {
    overflow: 'hidden',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.pill,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
    color: ACCENT,
    backgroundColor: CANVAS,
  },
  pay: {
    alignItems: 'center',
    marginTop: spacing.xl,
    paddingTop: spacing.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: LINE,
  },
  qrTile: {
    padding: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: LINE,
    backgroundColor: CARD_PAPER,
  },
  payTo: {
    marginTop: spacing.md,
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: CARD_INK,
  },
  upiId: {
    marginTop: 2,
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.body,
    color: ACCENT,
  },
  scanHint: {
    marginTop: spacing.sm,
    fontSize: fontSizes.small,
    textAlign: 'center',
    color: MUTED,
  },
});
