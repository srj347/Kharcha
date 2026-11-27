import { StyleSheet } from 'react-native';

import { colors, fontSizes, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  // Side padding keeps the label clear of the iOS glass capsule edge.
  button: {
    minHeight: 36,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  label: {
    fontSize: fontSizes.bodyLarge,
    fontWeight: '600',
    color: colors.accent,
  },
  disabled: {
    opacity: 0.4,
  },
});
