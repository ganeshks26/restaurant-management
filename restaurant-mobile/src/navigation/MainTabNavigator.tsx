import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/features/auth/context/AuthContext';
import { DashboardScreen } from '@/features/dashboard/screens/DashboardScreen';
import { MenuManagementScreen } from '@/features/menu/screens/MenuManagementScreen';
import { KitchenQueueScreen } from '@/features/orders/screens/KitchenQueueScreen';
import { WaiterOrdersScreen } from '@/features/orders/screens/WaiterOrdersScreen';
import { PaymentsScreen } from '@/features/payments/screens/PaymentsScreen';
import { ProfileScreen } from '@/features/profile/screens/ProfileScreen';
import { TablesScreen } from '@/features/tables/screens/TablesScreen';
import { colors } from '@/theme/colors';
import { MoreStackNavigator } from './MoreStackNavigator';
import type { MainTabParamList } from './routes';

const Tab = createBottomTabNavigator<MainTabParamList>();

type MaterialIconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const tabIcons: Record<keyof MainTabParamList, MaterialIconName> = {
  Dashboard: 'view-dashboard-outline',
  Menu: 'silverware-fork-knife',
  Orders: 'receipt-text-outline',
  Kitchen: 'chef-hat',
  Payments: 'cash-register',
  Tables: 'table-chair',
  Staff: 'account-group-outline',
  Inventory: 'package-variant-closed',
  Settings: 'cog-outline',
  Profile: 'account-circle-outline',
  More: 'dots-horizontal-circle-outline',
};

function tabScreenOptions(bottomInset: number, showLabels = true) {
  const bottomPadding = Math.max(16, bottomInset + 8);

  return {
    headerShown: true,
    tabBarHideOnKeyboard: true,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.textMuted,
    tabBarShowLabel: showLabels,
    tabBarLabelStyle: { fontSize: 11, fontWeight: '700' as const },
    tabBarStyle: {
      height: 58 + bottomPadding,
      paddingBottom: bottomPadding,
      paddingTop: 8,
    },
    tabBarItemStyle: {
      paddingVertical: 4,
    },
  };
}

function screenOptionsFor(name: keyof MainTabParamList) {
  return {
    tabBarIcon: ({ color, size }: { color: string; size: number }) => (
      <MaterialCommunityIcons name={tabIcons[name]} color={color} size={size + 2} />
    ),
  };
}

export function MainTabNavigator() {
  const { employee } = useAuth();
  const insets = useSafeAreaInsets();

  if (employee?.role === 'kitchen') {
    return (
      <Tab.Navigator screenOptions={tabScreenOptions(insets.bottom)}>
        <Tab.Screen name="Kitchen" component={KitchenQueueScreen} options={screenOptionsFor('Kitchen')} />
        <Tab.Screen name="Profile" component={ProfileScreen} options={screenOptionsFor('Profile')} />
      </Tab.Navigator>
    );
  }

  if (employee?.role === 'waiter') {
    return (
      <Tab.Navigator screenOptions={tabScreenOptions(insets.bottom)}>
        <Tab.Screen name="Tables" component={TablesScreen} options={screenOptionsFor('Tables')} />
        <Tab.Screen name="Menu" component={MenuManagementScreen} options={screenOptionsFor('Menu')} />
        <Tab.Screen name="Orders" component={WaiterOrdersScreen} options={screenOptionsFor('Orders')} />
        <Tab.Screen name="Profile" component={ProfileScreen} options={screenOptionsFor('Profile')} />
      </Tab.Navigator>
    );
  }

  return (
    <Tab.Navigator screenOptions={tabScreenOptions(insets.bottom, false)}>
      <Tab.Screen name="Dashboard" component={DashboardScreen} options={screenOptionsFor('Dashboard')} />
      <Tab.Screen name="Orders" component={WaiterOrdersScreen} options={screenOptionsFor('Orders')} />
      <Tab.Screen name="Payments" component={PaymentsScreen} options={screenOptionsFor('Payments')} />
      <Tab.Screen name="Kitchen" component={KitchenQueueScreen} options={screenOptionsFor('Kitchen')} />
      <Tab.Screen
        name="More"
        component={MoreStackNavigator}
        options={{ ...screenOptionsFor('More'), headerShown: false }}
      />
    </Tab.Navigator>
  );
}
