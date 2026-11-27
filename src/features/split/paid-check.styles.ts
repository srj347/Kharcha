import { StyleSheet } from 'react-native';

import { colors } from '@/shared/styles/tokens';

const SIZE = 26;

export const styles = StyleSheet.create({
  check: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
});
