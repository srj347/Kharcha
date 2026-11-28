import { StyleSheet } from 'react-native';

import { colors, spacing } from '@/shared/styles/tokens';

export const styles = StyleSheet.create({
  scroll: {
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.xl,
    gap: spacing.md,
    paddingBottom: 60,
  },
});
