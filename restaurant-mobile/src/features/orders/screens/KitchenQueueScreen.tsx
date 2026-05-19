import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { Animated, PanResponder, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, Surface, Text } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { useAuth } from '@/features/auth/context/AuthContext';
import { getOrders, updateOrderItemStatus, updateOrderStatus, type OrderItemStatus, type OrderStatus, type RestaurantOrder } from '@/features/orders/api/ordersApi';
import { useRealtime } from '@/realtime/RealtimeContext';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

const kitchenStatuses: OrderStatus[] = ['sent_to_kitchen', 'preparing', 'ready'];
type KitchenStage = 'all' | (typeof kitchenStatuses)[number];
const kitchenAlertSound = require('../../../assets/sounds/kitchen-alert.wav');

const laneMeta: Record<OrderStatus, { title: string; subtitle: string; background: string; border: string; text: string }> = {
  sent_to_kitchen: { title: 'New', subtitle: 'Waiting to start', background: '#EFF6FF', border: '#93C5FD', text: '#1D4ED8' },
  preparing: { title: 'In progress', subtitle: 'Cooking now', background: '#FFFBEB', border: '#FCD34D', text: '#92400E' },
  ready: { title: 'Ready', subtitle: 'Call captain', background: '#ECFDF5', border: '#86EFAC', text: '#166534' },
  served: { title: 'Served', subtitle: '', background: '#EEF2FF', border: '#A5B4FC', text: '#3730A3' },
  paid: { title: 'Paid', subtitle: '', background: '#F0FDFA', border: '#5EEAD4', text: '#0F766E' },
  cancelled: { title: 'Cancelled', subtitle: '', background: '#FEF2F2', border: '#FCA5A5', text: '#991B1B' },
};

function groupByStatus(orders: RestaurantOrder[]) {
  return kitchenStatuses.reduce<Record<OrderStatus, RestaurantOrder[]>>((result, status) => {
    result[status] = orders.filter((order) => order.status === status);
    return result;
  }, {} as Record<OrderStatus, RestaurantOrder[]>);
}

function tableCode(tableNumber: string) {
  return tableNumber.replace(/^table\s*/i, '').trim() || tableNumber;
}

function itemStatus(itemStatus: OrderItemStatus | undefined, orderStatus: OrderStatus): OrderItemStatus {
  if (itemStatus) return itemStatus;
  if (orderStatus === 'preparing' || orderStatus === 'ready' || orderStatus === 'served') return orderStatus;
  return 'sent_to_kitchen';
}

const itemStatusMeta: Record<OrderItemStatus, { label: string; background: string; text: string }> = {
  sent_to_kitchen: { label: 'New', background: '#DBEAFE', text: '#1D4ED8' },
  preparing: { label: 'Cooking', background: '#FEF3C7', text: '#92400E' },
  ready: { label: 'Pickup', background: '#DCFCE7', text: '#166534' },
  served: { label: 'Served', background: '#E0E7FF', text: '#3730A3' },
};

const stageFilters: Array<{ value: KitchenStage; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'sent_to_kitchen', label: 'New' },
  { value: 'preparing', label: 'Cooking' },
  { value: 'ready', label: 'Ready' },
];

type SwipeStageControlProps = {
  label: string;
  actionLabel: string;
  color: string;
  onComplete: () => Promise<void>;
};

function SwipeStageControl({ label, actionLabel, color, onComplete }: SwipeStageControlProps) {
  const translateX = useRef(new Animated.Value(0)).current;
  const [isSaving, setIsSaving] = useState(false);

  const panResponder = useMemo(
    () => PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) => Math.abs(gesture.dx) > 8 && Math.abs(gesture.dy) < 14,
      onPanResponderMove: (_event, gesture) => {
        translateX.setValue(Math.max(0, Math.min(gesture.dx, 170)));
      },
      onPanResponderRelease: (_event, gesture) => {
        if (gesture.dx < 108 || isSaving) {
          Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
          return;
        }

        setIsSaving(true);
        Animated.timing(translateX, { toValue: 170, duration: 140, useNativeDriver: true }).start(() => {
          void onComplete().finally(() => {
            setIsSaving(false);
            translateX.setValue(0);
          });
        });
      },
      onPanResponderTerminate: () => {
        Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start();
      },
    }),
    [isSaving, onComplete, translateX],
  );

  return (
    <View style={styles.swipeTrack}>
      <Text style={styles.swipeText}>{isSaving ? actionLabel : label}</Text>
      <Animated.View
        {...panResponder.panHandlers}
        style={[styles.swipeThumb, { backgroundColor: color, transform: [{ translateX }] }]}
      >
        <Text style={styles.swipeThumbText}>›</Text>
      </Animated.View>
    </View>
  );
}

export function KitchenQueueScreen() {
  const { employee, token } = useAuth();
  const { isConnected, lastOrderEvent, clearLastOrderEvent } = useRealtime();
  const alertPlayer = useAudioPlayer(kitchenAlertSound);
  const playedEventRef = useRef<number | null>(null);
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [activeStage, setActiveStage] = useState<KitchenStage>('all');

  const visibleOrders = useMemo(() => orders.filter((order) => kitchenStatuses.includes(order.status)), [orders]);
  const groupedOrders = useMemo(() => groupByStatus(visibleOrders), [visibleOrders]);
  const displayedStatuses = useMemo(() => activeStage === 'all' ? kitchenStatuses : [activeStage], [activeStage]);
  const queueStats = useMemo(() => {
    return visibleOrders.reduce(
      (stats, order) => {
        stats.tables.add(order.tableNumber);
        order.items.forEach((item) => {
          const status = itemStatus(item.status, order.status);
          if (status === 'sent_to_kitchen') stats.newItems += 1;
          if (status === 'preparing') stats.cookingItems += 1;
          if (status === 'ready') stats.readyItems += 1;
        });
        return stats;
      },
      { tables: new Set<string>(), newItems: 0, cookingItems: 0, readyItems: 0 },
    );
  }, [visibleOrders]);

  const loadOrders = useCallback(async () => {
    if (!token) return;
    setIsRefreshing(true);
    try {
      const response = await getOrders(token);
      setOrders(response.data);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load kitchen queue');
    } finally {
      setIsRefreshing(false);
    }
  }, [token]);

  useEffect(() => { loadOrders(); }, [loadOrders]);
  useEffect(() => {
    void setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'mixWithOthers',
    });
  }, []);
  useEffect(() => { if (lastOrderEvent) loadOrders(); }, [lastOrderEvent, loadOrders]);
  useEffect(() => {
    if (
      !soundEnabled ||
      employee?.role !== 'kitchen' ||
      !lastOrderEvent ||
      lastOrderEvent.type !== 'order:created' ||
      playedEventRef.current === lastOrderEvent.receivedAt ||
      Date.now() - lastOrderEvent.receivedAt > 10000
    ) {
      return;
    }

    playedEventRef.current = lastOrderEvent.receivedAt;
    alertPlayer.seekTo(0);
    alertPlayer.play();
  }, [alertPlayer, employee?.role, lastOrderEvent, soundEnabled]);

  async function moveOrder(order: RestaurantOrder, status: OrderStatus) {
    if (!token) return;
    try {
      setError(null);
      await updateOrderStatus(token, order._id, status);
      await loadOrders();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update order');
    }
  }

  async function moveItem(order: RestaurantOrder, itemIndex: number, status: OrderItemStatus) {
    if (!token) return;
    try {
      setError(null);
      await updateOrderItemStatus(token, order._id, itemIndex, status);
      await loadOrders();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : 'Unable to update item');
    }
  }

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={loadOrders} />}>
        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.headerText}>
              <Text style={styles.heroEyebrow}>Kitchen live board</Text>
              <Text variant="headlineMedium" style={styles.heroTitle}>Fire orders</Text>
            </View>
            <Button mode="contained" icon="refresh" onPress={loadOrders} buttonColor={colors.surface} textColor={colors.text}>Refresh</Button>
          </View>
          <View style={styles.statRow}>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{queueStats.tables.size}</Text><Text style={styles.heroStatLabel}>Tables</Text></View>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{queueStats.newItems}</Text><Text style={styles.heroStatLabel}>New</Text></View>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{queueStats.cookingItems}</Text><Text style={styles.heroStatLabel}>Cooking</Text></View>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{queueStats.readyItems}</Text><Text style={styles.heroStatLabel}>Ready</Text></View>
          </View>
          <View style={styles.chipRow}>
            <Chip icon={isConnected ? 'wifi' : 'wifi-off'} style={isConnected ? styles.liveChip : styles.offlineChip}>{isConnected ? 'Live' : 'Offline'}</Chip>
            {employee?.role === 'kitchen' ? (
              <Chip icon={soundEnabled ? 'volume-high' : 'volume-off'} onPress={() => setSoundEnabled((value) => !value)} style={styles.soundChip}>
                {soundEnabled ? 'Sound on' : 'Muted'}
              </Chip>
            ) : null}
          </View>
        </View>
        {lastOrderEvent?.order ? <Chip icon="bell" onClose={clearLastOrderEvent} style={styles.infoChip}>Table {tableCode(lastOrderEvent.order.tableNumber)} - {laneMeta[lastOrderEvent.order.status].title}</Chip> : null}
        {error ? <Chip icon="alert-circle" style={styles.errorChip}>{error}</Chip> : null}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stageFilterRow}>
          {stageFilters.map((filter) => {
            const isActive = activeStage === filter.value;
            const count = filter.value === 'all' ? visibleOrders.length : groupedOrders[filter.value]?.length ?? 0;
            return (
              <Chip
                key={filter.value}
                selected={isActive}
                onPress={() => setActiveStage(filter.value)}
                style={[styles.stageChip, isActive && styles.stageChipActive]}
                textStyle={isActive ? styles.stageChipTextActive : styles.stageChipText}
              >
                {filter.label} {count}
              </Chip>
            );
          })}
        </ScrollView>
        {visibleOrders.length === 0 ? <Surface elevation={1} style={styles.emptyCard}><Text variant="titleMedium" style={styles.sectionTitle}>No active orders</Text></Surface> : null}
        {displayedStatuses.map((status) => {
          const meta = laneMeta[status];
          const laneOrders = groupedOrders[status] ?? [];
          return (
            <Surface key={status} elevation={1} style={[styles.lane, { borderColor: meta.border, backgroundColor: meta.background }]}>
              <View style={styles.laneHead}>
                <View style={styles.laneTitleRow}>
                  <View style={[styles.laneIcon, { backgroundColor: meta.border }]}>
                    <MaterialCommunityIcons name={status === 'sent_to_kitchen' ? 'bell-ring-outline' : status === 'preparing' ? 'fire' : 'check-circle-outline'} size={22} color={meta.text} />
                  </View>
                  <View>
                    <Text variant="titleLarge" style={[styles.laneTitle, { color: meta.text }]}>{meta.title}</Text>
                    {meta.subtitle ? <Text style={styles.mutedText}>{meta.subtitle}</Text> : null}
                  </View>
                </View>
                <Chip compact style={{ backgroundColor: meta.border }} textStyle={{ color: meta.text }}>{laneOrders.length}</Chip>
              </View>
              {laneOrders.length === 0 ? (
                <Surface elevation={0} style={styles.emptyLaneCard}>
                  <MaterialCommunityIcons name="check-circle-outline" size={28} color={meta.text} />
                  <Text style={[styles.emptyLaneTitle, { color: meta.text }]}>Clear</Text>
                </Surface>
              ) : laneOrders.map((order) => {
                const itemCounts = order.items.reduce(
                  (counts, item) => {
                    const statusValue = itemStatus(item.status, order.status);
                    if (statusValue === 'sent_to_kitchen') counts.newItems += 1;
                    if (statusValue === 'preparing') counts.cookingItems += 1;
                    if (statusValue === 'ready') counts.readyItems += 1;
                    return counts;
                  },
                  { newItems: 0, cookingItems: 0, readyItems: 0 },
                );
                return (
                <Surface key={order._id} elevation={2} style={styles.orderCard}>
                  <View style={[styles.orderAccent, { backgroundColor: meta.text }]} />
                  <View style={styles.cardHead}>
                    <View style={[styles.tableBadge, { backgroundColor: meta.text }]}>
                      <Text style={styles.tableBadgeLabel}>Table</Text>
                      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.tableBadgeText}>{tableCode(order.tableNumber)}</Text>
                    </View>
                    <View style={styles.orderTitleWrap}>
                      <Text variant="titleLarge" style={styles.orderTitle}>Table {tableCode(order.tableNumber)}</Text>
                      <Text style={styles.mutedText}>{order.items.length} lines | Rs {order.total}</Text>
                    </View>
                    <Chip compact style={{ backgroundColor: meta.background }} textStyle={{ color: meta.text }}>{meta.title}</Chip>
                  </View>
                  <View style={styles.orderStatusStrip}>
                    <View style={styles.miniStatus}><Text style={styles.miniStatusValue}>{itemCounts.newItems}</Text><Text style={styles.miniStatusLabel}>New</Text></View>
                    <View style={styles.miniStatus}><Text style={styles.miniStatusValue}>{itemCounts.cookingItems}</Text><Text style={styles.miniStatusLabel}>Cooking</Text></View>
                    <View style={styles.miniStatus}><Text style={styles.miniStatusValue}>{itemCounts.readyItems}</Text><Text style={styles.miniStatusLabel}>Ready</Text></View>
                  </View>
                  <View style={styles.itemsBox}>
                    {order.items.map((item, index) => {
                      const status = itemStatus(item.status, order.status);
                      const statusMeta = itemStatusMeta[status];
                      return (
                        <View key={`${item.name}-${index}`} style={styles.itemRow}>
                          <View style={styles.itemMain}>
                            <View style={[styles.itemDot, { backgroundColor: statusMeta.text }]} />
                            <Text style={styles.itemText}>{item.quantity}x {item.name}</Text>
                            <Chip compact style={{ backgroundColor: statusMeta.background }} textStyle={{ color: statusMeta.text }}>{statusMeta.label}</Chip>
                          </View>
                          {status === 'sent_to_kitchen' ? (
                            <View style={styles.itemActionPanel}>
                              <SwipeStageControl label="Slide to start cooking" actionLabel="Starting..." color={laneMeta.preparing.text} onComplete={() => moveItem(order, index, 'preparing')} />
                              <Button compact mode="text" onPress={() => moveItem(order, index, 'preparing')}>Tap start</Button>
                            </View>
                          ) : null}
                          {status === 'preparing' ? (
                            <View style={styles.itemActionPanel}>
                              <SwipeStageControl label="Slide when ready" actionLabel="Marking ready..." color={colors.success} onComplete={() => moveItem(order, index, 'ready')} />
                              <Button compact mode="text" onPress={() => moveItem(order, index, 'ready')}>Tap ready</Button>
                            </View>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                  {order.notes ? <View style={styles.noteBox}><Text style={styles.noteText}>Note: {order.notes}</Text></View> : null}
                  {order.status === 'sent_to_kitchen' ? <Button mode="outlined" icon="chevron-double-right" onPress={() => moveOrder(order, 'preparing')} contentStyle={styles.actionButton}>Start all</Button> : null}
                  {order.status === 'preparing' ? <Button mode="outlined" icon="check-all" onPress={() => moveOrder(order, 'ready')} contentStyle={styles.actionButton}>Ready all</Button> : null}
                  {order.status === 'ready' ? <Chip icon="bell-ring" style={styles.readyChip}>Pickup</Chip> : null}
                </Surface>
                );
              })}
            </Surface>
          );
        })}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl },
  hero: { borderRadius: 28, padding: spacing.lg, gap: spacing.md, backgroundColor: '#111827' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerText: { flex: 1, gap: spacing.xs },
  title: { color: colors.text, fontWeight: '800' },
  heroEyebrow: { color: '#BFDBFE', fontWeight: '900' },
  heroTitle: { color: colors.surface, fontWeight: '900' },
  statRow: { flexDirection: 'row', gap: spacing.sm },
  heroStat: { flex: 1, borderRadius: 18, padding: spacing.sm, backgroundColor: 'rgba(255,255,255,0.1)', gap: 2 },
  heroStatValue: { color: colors.surface, fontSize: 22, fontWeight: '900' },
  heroStatLabel: { color: '#CBD5E1', fontSize: 11, fontWeight: '800' },
  sectionTitle: { color: colors.text, fontWeight: '800' },
  mutedText: { color: colors.textMuted, lineHeight: 21 },
  errorChip: { backgroundColor: '#FEE2E2' },
  successChip: { backgroundColor: '#DCFCE7' },
  infoChip: { backgroundColor: colors.primarySoft },
  liveChip: { backgroundColor: '#DCFCE7' },
  offlineChip: { backgroundColor: '#FEE2E2' },
  soundChip: { backgroundColor: '#DBEAFE' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  stageFilterRow: { gap: spacing.sm, paddingRight: spacing.lg },
  stageChip: { backgroundColor: colors.surface },
  stageChipActive: { backgroundColor: colors.primary },
  stageChipText: { color: colors.text },
  stageChipTextActive: { color: colors.surface, fontWeight: '900' },
  readyChip: { backgroundColor: '#DCFCE7', alignSelf: 'flex-start' },
  emptyCard: { borderRadius: 22, padding: spacing.lg, gap: spacing.sm, backgroundColor: colors.surface },
  lane: { borderRadius: 24, padding: spacing.md, gap: spacing.md, borderWidth: 1 },
  laneHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  laneTitleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  laneIcon: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  laneTitle: { fontWeight: '900' },
  emptyLaneCard: { borderRadius: 20, padding: spacing.lg, alignItems: 'center', gap: spacing.xs, backgroundColor: 'rgba(255,255,255,0.58)' },
  emptyLaneTitle: { fontWeight: '900' },
  orderCard: { borderRadius: 22, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surface, overflow: 'hidden' },
  orderAccent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 5 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tableBadge: { width: 70, height: 58, borderRadius: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs },
  tableBadgeLabel: { color: colors.surface, fontWeight: '800', fontSize: 11, lineHeight: 13, opacity: 0.9 },
  tableBadgeText: { color: colors.surface, fontWeight: '900', fontSize: 20, maxWidth: 56 },
  orderTitleWrap: { flex: 1, gap: spacing.xs },
  orderTitle: { color: colors.text, fontWeight: '900' },
  orderStatusStrip: { flexDirection: 'row', gap: spacing.sm },
  miniStatus: { flex: 1, borderRadius: 14, padding: spacing.sm, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: colors.border },
  miniStatusValue: { color: colors.text, fontSize: 18, fontWeight: '900' },
  miniStatusLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '800' },
  itemsBox: { gap: spacing.sm, paddingVertical: spacing.xs },
  itemRow: { gap: spacing.sm, padding: spacing.sm, borderRadius: 16, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: colors.border },
  itemMain: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  itemDot: { width: 10, height: 10, borderRadius: 999 },
  itemText: { flex: 1, color: colors.text, fontSize: 18, fontWeight: '800', lineHeight: 25 },
  itemActionPanel: { gap: spacing.xs },
  noteBox: { borderRadius: 14, padding: spacing.sm, backgroundColor: '#F8FAFC' },
  noteText: { color: colors.textMuted, fontWeight: '700' },
  swipeTrack: { height: 48, borderRadius: 999, justifyContent: 'center', overflow: 'hidden', backgroundColor: '#E5E7EB' },
  swipeText: { color: colors.textMuted, fontWeight: '900', textAlign: 'center' },
  swipeThumb: { position: 'absolute', left: 4, width: 42, height: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  swipeThumbText: { color: colors.surface, fontSize: 30, fontWeight: '900', lineHeight: 32 },
  actionButton: { height: 54 },
});
