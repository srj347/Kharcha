import { StyleSheet } from 'react-native';

import { cardColors, colors, fontSizes, radii, spacing } from '@/shared/styles/tokens';

import { WHATSAPP_GREEN } from './whatsapp-icon.component';

const CARD_WIDTH = '86%';

export const styles = StyleSheet.create({
  container: {
    gap: spacing.xl,
    paddingTop: spacing.lg,
  },
  picture: {
    alignItems: 'center',
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
  },
  // A second card behind the sample, tilted, so the picture reads as a wallet.
  backCard: {
    position: 'absolute',
    top: 0,
    width: CARD_WIDTH,
    aspectRatio: 1.586,
    borderRadius: radii.lg,
    borderCurve: 'continuous',
    backgroundColor: cardColors.blue,
    transform: [{ rotate: '-6deg' }, { translateX: -10 }],
  },
  card: {
    width: CARD_WIDTH,
    marginTop: spacing.md,
  },
  bubble: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    boxShadow: '0 6px 16px rgba(0, 0, 0, 0.22)',
  },
  bubbleIcon: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: WHATSAPP_GREEN,
  },
  bubbleText: {
    fontSize: fontSizes.small,
    fontWeight: '600',
    color: colors.text,
  },
  copy: {
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
  },
  title: {
    fontSize: fontSizes.heading,
    fontWeight: '700',
    textAlign: 'center',
    color: colors.text,
  },
  text: {
    fontSize: fontSizes.body,
    lineHeight: 21,
    textAlign: 'center',
    color: colors.textMuted,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    borderCurve: 'continuous',
    backgroundColor: colors.surface,
  },
  tilePressed: {
    opacity: 0.7,
  },
  tileText: {
    flex: 1,
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.text,
  },
});
