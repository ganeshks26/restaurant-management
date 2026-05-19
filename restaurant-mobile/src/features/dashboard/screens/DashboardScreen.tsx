import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Avatar, Button, Chip, Surface, Text } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { useAuth } from '@/features/auth/context/AuthContext';
import { getEmployees } from '@/features/employees/api/employeesApi';
import { getMenuItems } from '@/features/menu/api/menuApi';
import { getOrders, type OrderStatus, type RestaurantOrder } from '@/features/orders/api/ordersApi';
import { getRestaurantSettings, type RestaurantSettings } from '@/features/restaurant/api/restaurantApi';
import { getTables, type RestaurantTable, type TableStatus } from '@/features/tables/api/tablesApi';
import { useRealtime } from '@/realtime/RealtimeContext';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import type { Employee } from '@/types/auth';

type DashboardState = {
  orders: RestaurantOrder[];
  tables: RestaurantTable[];
  tableCounts: Record<TableStatus, number>;
  tableTotal: number;
  menuTotal: number;
  staff: Employee[] | null;
  settings: RestaurantSettings | null;
};

type StatCard = {
  label: string;
  value: string;
  caption: string;
  icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'];
  color: string;
  background: string;
};

const initialTableCounts: Record<TableStatus, number> = {
  available: 0,
  occupied: 0,
  reserved: 0,
  cleaning: 0,
};

const kitchenStatuses: OrderStatus[] = ['sent_to_kitchen', 'preparing', 'ready'];
const activeStatuses: OrderStatus[] = ['sent_to_kitchen', 'preparing', 'ready'];

function initials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function formatStatus(status: string) {
  return status.replace(/_/g, ' ');
}

function tableCode(tableNumber: string) {
  return tableNumber.replace(/^table\s*/i, '').trim() || tableNumber;
}

function isToday(dateValue: string) {
  const date = new Date(dateValue);
  const now = new Date();

  return date.toDateString() === now.toDateString();
}

function orderAge(createdAt: string) {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(createdAt).getTime()) / 60000));
  return minutes < 60 ? `${minutes}m ago` : `${Math.floor(minutes / 60)}h ago`;
}

function statusColor(status: OrderStatus) {
  if (status === 'ready') return colors.success;
  if (status === 'preparing') return colors.warning;
  if (status === 'cancelled') return colors.danger;
  if (status === 'served') return '#4F46E5';
  if (status === 'paid') return colors.accent;
  return colors.primary;
}

function money(value: number) {
  return `Rs ${value.toLocaleString('en-IN')}`;
}

export function DashboardScreen() {
  const { employee, token, logout } = useAuth();
  const { isConnected, lastOrderEvent } = useRealtime();
  const navigation = useNavigation<any>();
  const [dashboard, setDashboard] = useState<DashboardState>({
    orders: [],
    tables: [],
    tableCounts: initialTableCounts,
    tableTotal: 0,
    menuTotal: 0,
    staff: null,
    settings: null,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);

  const canManageStaff = employee?.role === 'owner' || employee?.role === 'manager';

  const loadDashboard = useCallback(async () => {
    if (!token) return;

    setIsLoading(true);
    setError('');

    try {
      const [ordersResponse, tablesResponse, menuResponse, settingsResponse, staffResponse] = await Promise.all([
        getOrders(token),
        getTables(token),
        getMenuItems(token),
        getRestaurantSettings(token),
        canManageStaff ? getEmployees(token) : Promise.resolve({ data: null }),
      ]);

      const nextTableCounts = tablesResponse.data.reduce<Record<TableStatus, number>>(
        (result, table) => {
          result[table.status] += 1;
          return result;
        },
        { ...initialTableCounts },
      );

      setDashboard({
        orders: ordersResponse.data,
        tables: tablesResponse.data,
        tableCounts: nextTableCounts,
        tableTotal: tablesResponse.data.length,
        menuTotal: menuResponse.data.length,
        staff: staffResponse.data,
        settings: settingsResponse.data,
      });
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load dashboard');
    } finally {
      setIsLoading(false);
    }
  }, [canManageStaff, token]);

  useFocusEffect(
    useCallback(() => {
      setAvatarFailed(false);
      void loadDashboard();
    }, [employee?.profileImageUrl, loadDashboard]),
  );

  const todayOrders = useMemo(() => dashboard.orders.filter((order) => isToday(order.createdAt)), [dashboard.orders]);
  const activeOrders = useMemo(() => dashboard.orders.filter((order) => activeStatuses.includes(order.status)), [dashboard.orders]);
  const kitchenOrders = useMemo(() => dashboard.orders.filter((order) => kitchenStatuses.includes(order.status)), [dashboard.orders]);
  const recentOrders = useMemo(() => dashboard.orders.slice(0, 4), [dashboard.orders]);
  const todayValue = useMemo(() => todayOrders.reduce((sum, order) => sum + order.total, 0), [todayOrders]);
  const availableTables = useMemo(() => dashboard.tables.filter((table) => table.status === 'available'), [dashboard.tables]);
  const occupiedTables = useMemo(() => dashboard.tables.filter((table) => table.status === 'occupied'), [dashboard.tables]);

  const kitchenCounts = useMemo(
    () => ({
      sent_to_kitchen: kitchenOrders.filter((order) => order.status === 'sent_to_kitchen').length,
      preparing: kitchenOrders.filter((order) => order.status === 'preparing').length,
      ready: kitchenOrders.filter((order) => order.status === 'ready').length,
    }),
    [kitchenOrders],
  );

  const stats: StatCard[] = [
    {
      label: "Today's orders",
      value: String(todayOrders.length),
      caption: 'All orders',
      icon: 'receipt-text-outline',
      color: colors.primary,
      background: '#E0ECFF',
    },
    {
      label: 'Kitchen queue',
      value: String(kitchenOrders.length),
      caption: 'New / cooking / ready',
      icon: 'chef-hat',
      color: colors.warning,
      background: '#FFF4D6',
    },
    {
      label: 'Menu items',
      value: String(dashboard.menuTotal),
      caption: 'Available dishes',
      icon: 'silverware-fork-knife',
      color: colors.accent,
      background: '#DDF7F2',
    },
    {
      label: 'Active orders',
      value: String(activeOrders.length),
      caption: 'Open orders',
      icon: 'chart-line',
      color: '#7C3AED',
      background: '#EEE7FF',
    },
  ];

  const setupAlerts = [
    !dashboard.settings?.name ? 'Add restaurant name in Settings' : '',
    dashboard.tableTotal === 0 ? 'Create tables before taking dine-in orders' : '',
    dashboard.menuTotal === 0 ? 'Add menu items with images for captains' : '',
    dashboard.staff && !dashboard.staff.some((member) => member.role === 'waiter' && member.isActive) ? 'Create at least one captain login' : '',
    dashboard.staff && !dashboard.staff.some((member) => member.role === 'kitchen' && member.isActive) ? 'Create at least one kitchen login' : '',
  ].filter(Boolean);

  return (
    <Screen padded={false}>
      <ScrollView
        refreshControl={<RefreshControl refreshing={isLoading} onRefresh={loadDashboard} />}
        contentContainerStyle={styles.content}
      >
        <Surface elevation={0} style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.profileRow}>
              {employee?.profileImageUrl && !avatarFailed ? (
                <Avatar.Image
                  size={54}
                  source={{ uri: employee.profileImageUrl }}
                  onError={() => setAvatarFailed(true)}
                />
              ) : (
                <Avatar.Text size={54} label={initials(employee?.displayName ?? employee?.name ?? 'Owner')} />
              )}
              <View style={styles.profileText}>
                <Text style={styles.kicker}>{dashboard.settings?.name ?? 'Restaurant dashboard'}</Text>
                <Text variant="headlineSmall" style={styles.title}>
                  {employee?.displayName ?? employee?.name}
                </Text>
              </View>
            </View>
            <Chip
              compact
              icon={isConnected ? 'access-point' : 'access-point-off'}
              style={[styles.liveChip, isConnected ? styles.liveChipOn : styles.liveChipOff]}
              textStyle={styles.liveChipText}
            >
              {isConnected ? 'Live' : 'Offline'}
            </Chip>
          </View>

          {lastOrderEvent?.order ? (
            <View style={styles.liveEvent}>
              <MaterialCommunityIcons name="bell-ring-outline" size={19} color={colors.primary} />
              <Text style={styles.liveEventText}>
                Table {tableCode(lastOrderEvent.order.tableNumber)} {formatStatus(lastOrderEvent.type.replace('order:', ''))}
              </Text>
            </View>
          ) : null}
        </Surface>

        {error ? (
          <Surface elevation={1} style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Button compact onPress={loadDashboard}>Retry</Button>
          </Surface>
        ) : null}

        <View style={styles.statsGrid}>
          {stats.map((stat) => (
            <Surface key={stat.label} elevation={1} style={styles.statCard}>
              <View style={[styles.statIcon, { backgroundColor: stat.background }]}>
                <MaterialCommunityIcons name={stat.icon} size={24} color={stat.color} />
              </View>
              <Text style={styles.statValue}>{stat.value}</Text>
              <Text style={styles.statLabel}>{stat.label}</Text>
              <Text style={styles.statCaption}>{stat.caption}</Text>
            </Surface>
          ))}
        </View>

        <Surface elevation={1} style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View>
              <Text variant="titleLarge" style={styles.sectionTitle}>Table floor</Text>
            </View>
            <Button compact mode="text" onPress={() => navigation.navigate('More', { screen: 'Tables' })}>Open</Button>
          </View>
          <View style={styles.tableSnapshot}>
            <View style={styles.tableMetric}>
              <MaterialCommunityIcons name="table-chair" size={26} color={colors.success} />
              <Text style={styles.tableMetricValue}>{dashboard.tableCounts.available}</Text>
              <Text style={styles.tableMetricLabel}>Available</Text>
              <View style={styles.tableChipWrap}>
                {availableTables.length === 0 ? <Text style={styles.emptyTableText}>None</Text> : availableTables.slice(0, 6).map((table) => (
                  <Chip key={table._id} compact style={styles.availableTableChip} textStyle={styles.tableChipText}>{tableCode(table.tableNumber)}</Chip>
                ))}
                {availableTables.length > 6 ? <Text style={styles.moreTableText}>+{availableTables.length - 6}</Text> : null}
              </View>
            </View>
            <View style={styles.tableMetric}>
              <MaterialCommunityIcons name="silverware-fork-knife" size={26} color={colors.primary} />
              <Text style={styles.tableMetricValue}>{dashboard.tableCounts.occupied}</Text>
              <Text style={styles.tableMetricLabel}>Occupied</Text>
              <View style={styles.tableChipWrap}>
                {occupiedTables.length === 0 ? <Text style={styles.emptyTableText}>None</Text> : occupiedTables.slice(0, 6).map((table) => (
                  <Chip key={table._id} compact style={styles.occupiedTableChip} textStyle={styles.tableChipText}>{tableCode(table.tableNumber)}</Chip>
                ))}
                {occupiedTables.length > 6 ? <Text style={styles.moreTableText}>+{occupiedTables.length - 6}</Text> : null}
              </View>
            </View>
          </View>
          <View style={styles.tableBar}>
            <View
              style={[
                styles.tableBarFill,
                {
                  flex: Math.max(dashboard.tableCounts.available, dashboard.tableCounts.available === 0 ? 0 : 1),
                  backgroundColor: colors.success,
                },
              ]}
            />
            <View
              style={[
                styles.tableBarFill,
                {
                  flex: Math.max(dashboard.tableCounts.occupied, dashboard.tableCounts.occupied === 0 ? 0 : 1),
                  backgroundColor: colors.primary,
                },
              ]}
            />
          </View>
        </Surface>

        <Surface elevation={1} style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View>
              <Text variant="titleLarge" style={styles.sectionTitle}>Kitchen pulse</Text>
            </View>
            <Button compact mode="text" onPress={() => navigation.navigate('Kitchen')}>Open</Button>
          </View>
          <View style={styles.kitchenGrid}>
            <KitchenStage label="New" value={kitchenCounts.sent_to_kitchen} color={colors.primary} />
            <KitchenStage label="Cooking" value={kitchenCounts.preparing} color={colors.warning} />
            <KitchenStage label="Ready" value={kitchenCounts.ready} color={colors.success} />
          </View>
        </Surface>

        <Surface elevation={1} style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <View>
              <Text variant="titleLarge" style={styles.sectionTitle}>Recent orders</Text>
            </View>
            <Button compact mode="text" onPress={() => navigation.navigate('Orders')}>Open</Button>
          </View>
          {recentOrders.length === 0 ? (
            <Text style={styles.mutedText}>No orders yet</Text>
          ) : (
            recentOrders.map((order) => (
              <View key={order._id} style={styles.orderRow}>
                <View style={styles.orderTableBadge}>
                  <Text style={styles.orderTableLabel}>Table</Text>
                  <Text numberOfLines={1} adjustsFontSizeToFit style={styles.orderTableText}>{tableCode(order.tableNumber)}</Text>
                </View>
                <View style={styles.orderInfo}>
                  <Text style={styles.orderTitle}>
                    {order.items.length} items - {money(order.total)}
                  </Text>
                  <Text style={styles.mutedText}>{orderAge(order.createdAt)}</Text>
                </View>
                <View style={styles.orderStatusPill}>
                  <View style={[styles.orderStatusDot, { backgroundColor: statusColor(order.status) }]} />
                  <Text style={styles.orderStatusText}>{formatStatus(order.status)}</Text>
                </View>
              </View>
            ))
          )}
        </Surface>

        <Surface elevation={1} style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text variant="titleLarge" style={styles.sectionTitle}>Today's value</Text>
            <Text style={styles.valueText}>{money(todayValue)}</Text>
          </View>
        </Surface>

        {setupAlerts.length > 0 ? (
          <Surface elevation={1} style={styles.sectionCard}>
            <View style={styles.sectionHeader}>
              <View>
                <Text variant="titleLarge" style={styles.sectionTitle}>Needs attention</Text>
              </View>
            </View>
            {setupAlerts.map((alert) => (
              <View key={alert} style={styles.alertRow}>
                <MaterialCommunityIcons name="alert-circle-outline" size={22} color={colors.warning} />
                <Text style={styles.alertText}>{alert}</Text>
              </View>
            ))}
          </Surface>
        ) : null}

        <Button mode="outlined" icon="logout" onPress={logout} style={styles.logoutButton}>
          Logout
        </Button>
      </ScrollView>
    </Screen>
  );
}

function KitchenStage({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={styles.kitchenStage}>
      <View style={[styles.stageDot, { backgroundColor: color }]} />
      <Text style={styles.stageValue}>{value}</Text>
      <Text style={styles.stageLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  hero: {
    borderRadius: 28,
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.text,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  profileRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  profileText: {
    flex: 1,
    gap: spacing.xs,
  },
  kicker: {
    color: '#BFDBFE',
    fontWeight: '700',
  },
  title: {
    color: colors.surface,
    fontWeight: '900',
  },
  liveChip: {
    borderWidth: 1,
  },
  liveChipOn: {
    backgroundColor: '#DCFCE7',
    borderColor: '#86EFAC',
  },
  liveChipOff: {
    backgroundColor: '#F3F4F6',
    borderColor: colors.border,
  },
  liveChipText: {
    fontWeight: '800',
  },
  heroText: {
    color: '#D1D5DB',
    lineHeight: 22,
  },
  liveEvent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 16,
    backgroundColor: '#EFF6FF',
  },
  liveEventText: {
    flex: 1,
    color: colors.text,
    fontWeight: '700',
  },
  errorCard: {
    borderRadius: 18,
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: '#FEF2F2',
  },
  errorText: {
    color: colors.danger,
    fontWeight: '700',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  statCard: {
    width: '48%',
    minHeight: 150,
    borderRadius: 22,
    padding: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
  statIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    color: colors.text,
    fontSize: 25,
    fontWeight: '900',
  },
  statLabel: {
    color: colors.text,
    fontWeight: '800',
  },
  statCaption: {
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 17,
  },
  sectionCard: {
    borderRadius: 24,
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  sectionTitle: {
    color: colors.text,
    fontWeight: '900',
  },
  mutedText: {
    color: colors.textMuted,
    lineHeight: 21,
  },
  tableSnapshot: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  tableMetric: {
    flex: 1,
    minHeight: 158,
    borderRadius: 20,
    padding: spacing.md,
    gap: spacing.xs,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: colors.border,
  },
  tableMetricValue: {
    color: colors.text,
    fontSize: 30,
    fontWeight: '900',
  },
  tableMetricLabel: {
    color: colors.textMuted,
    fontWeight: '900',
  },
  tableChipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingTop: spacing.xs,
  },
  availableTableChip: {
    width: '30%',
    backgroundColor: '#DCFCE7',
  },
  occupiedTableChip: {
    width: '30%',
    backgroundColor: '#DBEAFE',
  },
  tableChipText: {
    fontSize: 12,
    fontWeight: '900',
    color: colors.text,
    textAlign: 'center',
  },
  emptyTableText: {
    color: colors.textMuted,
    fontWeight: '700',
  },
  moreTableText: {
    color: colors.textMuted,
    fontWeight: '900',
    alignSelf: 'center',
  },
  tableBar: {
    height: 12,
    borderRadius: 999,
    flexDirection: 'row',
    overflow: 'hidden',
    backgroundColor: '#EEF2F7',
  },
  tableBarFill: {
    height: '100%',
  },
  kitchenGrid: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  kitchenStage: {
    flex: 1,
    minHeight: 96,
    borderRadius: 18,
    padding: spacing.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
  },
  stageDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  stageValue: {
    color: colors.text,
    fontSize: 25,
    fontWeight: '900',
  },
  stageLabel: {
    color: colors.textMuted,
    fontWeight: '800',
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: 18,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: colors.border,
  },
  orderTableBadge: {
    width: 66,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2F7',
  },
  orderTableLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
    lineHeight: 13,
    opacity: 0.9,
  },
  orderTableText: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '900',
    maxWidth: 54,
  },
  orderInfo: {
    flex: 1,
  },
  orderTitle: {
    color: colors.text,
    fontWeight: '800',
  },
  orderStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  orderStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  orderStatusText: {
    color: colors.textMuted,
    fontWeight: '900',
    textTransform: 'capitalize',
  },
  valueText: {
    color: colors.primary,
    fontSize: 22,
    fontWeight: '900',
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: 16,
    backgroundColor: '#FFFBEB',
  },
  alertText: {
    flex: 1,
    color: colors.text,
    fontWeight: '700',
  },
  logoutButton: {
    borderRadius: 16,
  },
});
