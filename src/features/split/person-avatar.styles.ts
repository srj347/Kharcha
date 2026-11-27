import { StyleSheet } from 'react-native';

import { fonts } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  letters: {
    fontFamily: fonts.amount,
    letterSpacing: 0.3,
  },
});
