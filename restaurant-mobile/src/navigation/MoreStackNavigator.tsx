import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { EmployeesScreen } from '@/features/employees/screens/EmployeesScreen';
import { MenuManagementScreen } from '@/features/menu/screens/MenuManagementScreen';
import { ProfileScreen } from '@/features/profile/screens/ProfileScreen';
import { RestaurantSettingsScreen } from '@/features/restaurant/screens/RestaurantSettingsScreen';
import { TablesScreen } from '@/features/tables/screens/TablesScreen';
import { MoreScreen } from '@/screens/MoreScreen';
import { PlaceholderScreen } from '@/screens/PlaceholderScreen';
import { colors } from '@/theme/colors';
import type { MoreStackParamList } from './routes';

const Stack = createNativeStackNavigator<MoreStackParamList>();

export function MoreStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        contentStyle: { backgroundColor: colors.background },
        headerShadowVisible: false,
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '800' },
      }}
    >
      <Stack.Screen name="MoreHome" component={MoreScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Tables" component={TablesScreen} options={{ title: 'Tables' }} />
      <Stack.Screen name="Menu" component={MenuManagementScreen} options={{ title: 'Menu' }} />
      <Stack.Screen name="Staff" component={EmployeesScreen} options={{ title: 'Staff' }} />
      <Stack.Screen name="Inventory" component={PlaceholderScreen} options={{ title: 'Inventory' }} />
      <Stack.Screen name="Settings" component={RestaurantSettingsScreen} options={{ title: 'Restaurant Settings' }} />
      <Stack.Screen name="Profile" component={ProfileScreen} options={{ title: 'Profile' }} />
    </Stack.Navigator>
  );
}
