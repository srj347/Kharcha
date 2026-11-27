import { DynamicColorIOS, Platform, StyleSheet, type ColorValue } from 'react-native';

import { colors, fontSizes, radii, spacing } from '@/shared/styles/tokens';

function dynamic(light: string, dark: string): ColorValue {
  return Platform.OS === 'ios' ? DynamicColorIOS({ light, dark }) : light;
}

// iOS system colours, so the mock screens look like the real iOS apps.
export const mockColors = {
  blue: dynamic('#007AFF', '#0A84FF'),
  blueSoft: dynamic('rgba(0,122,255,0.12)', 'rgba(10,132,255,0.22)'),
  green: dynamic('#34C759', '#30D158'),
  orange: dynamic('#FF9500', '#FF9F0A'),
  purple: dynamic('#AF52DE', '#BF5AF2'),
  gray: dynamic('#8E8E93', '#8E8E93'),
};

// Mock text stays small: large Dynamic Type would break the drawn screens.
// The step captions under each mock scale as usual.
export const MOCK_FONT_SCALE = 1.2;

export const styles = StyleSheet.create({
  screen: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  topBar: {
    minHeight: 32,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topBarSide: {
    minWidth: 32,
    flexDirection: 'row',
  },
  circleButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  circleButtonBlue: {
    backgroundColor: mockColors.blue,
  },
  pillButton: {
    height: 32,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: mockColors.blue,
  },
  pillButtonText: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  largeTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.text,
  },
  smallTitle: {
    flex: 1,
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.text,
  },
  group: {
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
  row: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radii.sm,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  rowDivider: {
    position: 'absolute',
    top: 0,
    left: spacing.md,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
  },
  target: {
    borderColor: mockColors.blue,
    backgroundColor: mockColors.blueSoft,
  },
  dim: {
    opacity: 0.4,
  },
  rowLabel: {
    flex: 1,
    fontSize: fontSizes.caption,
    color: colors.text,
  },
  rowValue: {
    fontSize: fontSizes.caption,
    color: mockColors.blue,
  },
  rowValueMuted: {
    fontSize: fontSizes.caption,
    color: colors.textMuted,
  },
  sectionHeader: {
    marginBottom: -4,
    paddingHorizontal: spacing.md,
    fontSize: fontSizes.small,
    fontWeight: '600',
    color: colors.textMuted,
  },
  phoneArea: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  phoneBack: {
    width: 96,
    height: 180,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  cameraBump: {
    position: 'absolute',
    top: 8,
    left: 8,
    width: 38,
    height: 38,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
    padding: 5,
    borderRadius: 11,
    backgroundColor: colors.surfaceMuted,
  },
  lens: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: colors.border,
  },
  phoneCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Same size as a round button, so TapHint "around" is centred on it.
  tapAnchor: {
    width: 32,
    height: 32,
  },
  phoneTapDot: {
    top: 11,
    left: 11,
  },
  rowSubtitle: {
    fontSize: fontSizes.small,
    color: colors.textMuted,
  },
  appIcon: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1E6B52',
  },
  tile: {
    width: 128,
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.sm,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  tileText: {
    fontSize: fontSizes.caption,
    fontWeight: '600',
    color: colors.text,
  },
  searchField: {
    height: 34,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  searchText: {
    flex: 1,
    fontSize: fontSizes.caption,
    color: colors.text,
  },
  action: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
  },
  actionWord: {
    fontSize: fontSizes.body,
    fontWeight: '600',
    color: colors.text,
  },
  token: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  tokenText: {
    fontSize: fontSizes.body,
    color: colors.textMuted,
  },
  tokenSet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: mockColors.blueSoft,
  },
  tokenSetText: {
    fontSize: fontSizes.body,
    color: mockColors.blue,
  },
  keyboardBar: {
    overflow: 'hidden',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: spacing.xs,
    padding: spacing.xs,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  barItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radii.pill,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  barText: {
    fontSize: fontSizes.small,
    color: colors.text,
  },
  tapHintAround: {
    position: 'absolute',
    top: -6,
    left: -6,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tapRingAround: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  rowText: {
    flex: 1,
  },
  tileHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  keyboardArea: {
    gap: 6,
  },
  barTextTarget: {
    fontWeight: '600',
    color: mockColors.blue,
  },
  swipeHint: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: spacing.xs,
  },
  swipeText: {
    fontSize: fontSizes.small,
    fontWeight: '600',
    color: mockColors.blue,
  },
  tapRing: {
    position: 'absolute',
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: mockColors.blue,
  },
  tapDot: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: mockColors.blue,
  },
  tapHint: {
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
