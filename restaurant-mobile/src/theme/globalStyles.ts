import { StyleSheet } from 'react-native';

import { colors } from './colors';
import { spacing } from './spacing';

export const globalStyles = StyleSheet.create({
  contentStack: {
    gap: spacing.md,
  },
  loadingText: {
    marginTop: spacing.md,
    color: colors.textMuted,
    textAlign: 'center',
  },
  centeredContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '700',
  },
  bodyText: {
    color: colors.textMuted,
    fontSize: 16,
    lineHeight: 24,
  },
});
