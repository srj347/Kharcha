import { StyleSheet } from 'react-native';

import { colors, fontSizes, MIN_TOUCH_SIZE } from '@/shared/styles/tokens';

const PADDING = 3;

export const styles = StyleSheet.create({
  track: {
    flex: 1,
    height: MIN_TOUCH_SIZE,
    flexDirection: 'row',
    padding: PADDING,
    borderRadius: MIN_TOUCH_SIZE / 2,
    backgroundColor: colors.surfaceMuted,
  },
  thumb: {
    position: 'absolute',
    top: PADDING,
    bottom: PADDING,
    left: PADDING,
    borderRadius: (MIN_TOUCH_SIZE - PADDING * 2) / 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.raised,
  },
  segment: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  label: {
    fontSize: fontSizes.body,
    fontWeight: '500',
    color: colors.textMuted,
  },
  labelActive: {
    fontWeight: '600',
    color: colors.text,
  },
});
