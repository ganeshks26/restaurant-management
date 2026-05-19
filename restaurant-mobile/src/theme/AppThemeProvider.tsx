import type { PropsWithChildren } from 'react';
import { MD3LightTheme, PaperProvider } from 'react-native-paper';

import { colors } from './colors';

const paperTheme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: colors.primary,
    secondary: colors.accent,
    background: colors.background,
    surface: colors.surface,
    error: colors.danger,
  },
};

export function AppThemeProvider({ children }: PropsWithChildren) {
  return <PaperProvider theme={paperTheme}>{children}</PaperProvider>;
}
