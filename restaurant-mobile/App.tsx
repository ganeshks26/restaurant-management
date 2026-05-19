import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from './src/features/auth/context/AuthContext';
import { RootNavigator } from './src/navigation/RootNavigator';
import { RealtimeProvider } from './src/realtime/RealtimeContext';
import { AppThemeProvider } from './src/theme/AppThemeProvider';

export default function App() {
  return (
    <SafeAreaProvider>
      <AppThemeProvider>
        <AuthProvider>
          <RealtimeProvider>
            <RootNavigator />
            <StatusBar style="auto" />
          </RealtimeProvider>
        </AuthProvider>
      </AppThemeProvider>
    </SafeAreaProvider>
  );
}
