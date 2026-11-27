import { StyleSheet } from 'react-native';

import { fonts, fontSizes, radii, spacing } from '@/shared/styles/tokens';

// A real card is 85.6 × 53.98 mm.
const CARD_RATIO = 1.586;
const WHITE = '#FFFFFF';
const WHITE_MUTED = 'rgba(255,255,255,0.72)';

export const styles = StyleSheet.create({
  card: {
    width: '100%',
    aspectRatio: CARD_RATIO,
    borderRadius: radii.lg,
    padding: spacing.xl,
    overflow: 'hidden',
    justifyContent: 'space-between',
    borderCurve: 'continuous',
    boxShadow: '0 10px 24px rgba(0, 0, 0, 0.18)',
  },
  // Two soft circles give the flat colour some depth, like a printed card.
  glow: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.09)',
  },
  glowTop: {
    width: 260,
    height: 260,
    top: -140,
    right: -80,
  },
  glowBottom: {
    width: 220,
    height: 220,
    bottom: -150,
    left: -60,
    backgroundColor: 'rgba(0,0,0,0.10)',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  issuer: {
    flexShrink: 1,
    fontSize: fontSizes.bodyLarge,
    fontWeight: '700',
    color: WHITE,
  },
  kind: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1,
    color: WHITE_MUTED,
  },
  defaultBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.pill,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  defaultText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    color: WHITE,
  },
  chip: {
    width: 40,
    height: 30,
    borderRadius: 7,
    backgroundColor: 'rgba(255, 222, 160, 0.75)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(0,0,0,0.2)',
  },
  kindSymbol: {
    width: 30,
    height: 30,
  },
  middle: {
    gap: 2,
  },
  number: {
    fontFamily: fonts.amountMedium,
    fontSize: 21,
    letterSpacing: 1.5,
    color: WHITE,
  },
  upiId: {
    fontFamily: fonts.amountMedium,
    fontSize: 20,
    color: WHITE,
  },
  subLine: {
    fontSize: fontSizes.caption,
    letterSpacing: 0.5,
    color: WHITE_MUTED,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.lg,
  },
  bottomText: {
    flex: 1,
    gap: 2,
  },
  caption: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 1,
    color: WHITE_MUTED,
  },
  holder: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    letterSpacing: 0.8,
    color: WHITE,
  },
  expiryBlock: {
    gap: 2,
  },
  expiry: {
    fontFamily: fonts.amountMedium,
    fontSize: fontSizes.body,
    color: WHITE,
  },
  networkText: {
    fontSize: 20,
    fontWeight: '800',
    fontStyle: 'italic',
    color: WHITE,
  },
  visa: {
    fontSize: 24,
    letterSpacing: 1,
  },
  networkSmall: {
    fontSize: 10,
    letterSpacing: 0,
  },
  mastercard: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  mcCircle: {},
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
