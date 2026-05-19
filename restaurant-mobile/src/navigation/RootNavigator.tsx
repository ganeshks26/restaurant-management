import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, Text } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { useAuth } from '@/features/auth/context/AuthContext';
import { SignInScreen } from '@/features/auth/screens/SignInScreen';
import { globalStyles } from '@/theme/globalStyles';
import { MainTabNavigator } from './MainTabNavigator';
import type { RootStackParamList } from './routes';

const Stack = createNativeStackNavigator<RootStackParamList>();

function AuthLoadingScreen() {
  return (
    <Screen>
      <ActivityIndicator size="large" />
      <Text style={globalStyles.loadingText}>Preparing your workspace</Text>
    </Screen>
  );
}

export function RootNavigator() {
  const { employee, isLoading } = useAuth();

  if (isLoading) {
    return <AuthLoadingScreen />;
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {employee ? (
          <Stack.Screen name="Main" component={MainTabNavigator} />
        ) : (
          <Stack.Screen name="Auth" component={SignInScreen} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}
