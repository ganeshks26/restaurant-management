import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RouteProp, useRoute } from '@react-navigation/native';
import { Image, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, Divider, Menu, Searchbar, Surface, Text, TextInput } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { useAuth } from '@/features/auth/context/AuthContext';
import { getMenuCategories, getMenuItems, type MenuCategory, type MenuItem } from '@/features/menu/api/menuApi';
import { createOrder, getOrders, updateOrder, updateOrderItemStatus, updateOrderStatus, type OrderItem, type OrderItemStatus, type RestaurantOrder } from '@/features/orders/api/ordersApi';
import { getTables, type RestaurantTable } from '@/features/tables/api/tablesApi';
import { useRealtime } from '@/realtime/RealtimeContext';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import type { MainTabParamList } from '@/navigation/routes';

const editableStatuses = ['sent_to_kitchen'] as const;

const statusMeta: Record<RestaurantOrder['status'], { label: string; background: string; text: string }> = {
  sent_to_kitchen: { label: 'Sent', background: '#DBEAFE', text: '#1D4ED8' },
  preparing: { label: 'Preparing', background: '#FEF3C7', text: '#92400E' },
  ready: { label: 'Ready', background: '#DCFCE7', text: '#166534' },
  served: { label: 'Served', background: '#E0E7FF', text: '#3730A3' },
  paid: { label: 'Paid', background: '#CCFBF1', text: '#0F766E' },
  cancelled: { label: 'Cancelled', background: '#FEE2E2', text: '#991B1B' },
};

const itemStatusMeta: Record<OrderItemStatus, { label: string; background: string; text: string }> = {
  sent_to_kitchen: { label: 'Sent', background: '#DBEAFE', text: '#1D4ED8' },
  preparing: { label: 'Preparing', background: '#FEF3C7', text: '#92400E' },
  ready: { label: 'Ready', background: '#DCFCE7', text: '#166534' },
  served: { label: 'Served', background: '#E0E7FF', text: '#3730A3' },
};

function tableCode(tableNumber: string) {
  return tableNumber.replace(/^table\s*/i, '').trim() || tableNumber;
}

function itemStatus(itemStatusValue: OrderItemStatus | undefined, orderStatus: RestaurantOrder['status']): OrderItemStatus {
  if (itemStatusValue) return itemStatusValue;
  if (orderStatus === 'preparing' || orderStatus === 'ready' || orderStatus === 'served') return orderStatus;
  return 'sent_to_kitchen';
}

export function WaiterOrdersScreen() {
  const { token } = useAuth();
  const route = useRoute<RouteProp<MainTabParamList, 'Orders'>>();
  const { isConnected, lastOrderEvent, lastMenuEventAt, clearLastOrderEvent } = useRealtime();
  const handledRouteTableRef = useRef<string | null>(null);
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<RestaurantOrder[]>([]);
  const [selectedTable, setSelectedTable] = useState<RestaurantTable | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [tableMenuVisible, setTableMenuVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [itemNotes, setItemNotes] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'active' | 'take'>('active');

  const activeOrders = useMemo(() => orders.filter((order) => !['served', 'paid', 'cancelled'].includes(order.status)), [orders]);
  const visibleMenuItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return menuItems.filter((item) => {
      const matchesCategory = selectedCategory ? item.category === selectedCategory : true;
      const matchesSearch = query ? `${item.name} ${item.category}`.toLowerCase().includes(query) : true;
      return matchesCategory && matchesSearch;
    });
  }, [menuItems, searchQuery, selectedCategory]);
  const isEditingOrder = Boolean(editingOrderId);

  const orderItems = useMemo<OrderItem[]>(() => {
    return menuItems.map((item) => ({ item, quantity: quantities[item._id] ?? 0 }))
      .filter(({ quantity }) => quantity > 0)
      .map(({ item, quantity }) => ({
        menuItemId: item._id,
        name: itemNotes[item._id]?.trim() ? `${item.name} (${itemNotes[item._id].trim()})` : item.name,
        quantity,
        price: item.price,
      }));
  }, [itemNotes, menuItems, quantities]);

  const total = useMemo(() => orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0), [orderItems]);
  const itemCount = useMemo(() => orderItems.reduce((sum, item) => sum + item.quantity, 0), [orderItems]);
  const canSendOrder = (Boolean(selectedTable) || Boolean(editingOrderId)) && orderItems.length > 0 && !isSaving;

  const loadData = useCallback(async () => {
    if (!token) return;
    setIsRefreshing(true);
    try {
      const [tableResponse, categoryResponse, menuResponse, orderResponse] = await Promise.all([getTables(token), getMenuCategories(token), getMenuItems(token, true), getOrders(token)]);
      setTables(tableResponse.data.filter((table) => table.isActive));
      setCategories(categoryResponse.data.filter((category) => category.isActive));
      setMenuItems(menuResponse.data);
      setOrders(orderResponse.data);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load order data');
    } finally {
      setIsRefreshing(false);
    }
  }, [token]);

  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => { if (lastOrderEvent) loadData(); }, [lastOrderEvent, loadData]);
  useEffect(() => { if (lastMenuEventAt) loadData(); }, [lastMenuEventAt, loadData]);
  useEffect(() => {
    if (!route.params?.tableId) {
      handledRouteTableRef.current = null;
      return;
    }

    if (handledRouteTableRef.current === route.params.tableId) {
      return;
    }

    const routedTable = tables.find((table) => table._id === route.params?.tableId);

    if (routedTable) {
      handledRouteTableRef.current = route.params.tableId;
      setSelectedTable(routedTable);
      setEditingOrderId(null);
      setActiveTab('take');
    }
  }, [route.params?.tableId, tables]);

  function resetDraft() { setSelectedTable(null); setQuantities({}); setItemNotes({}); setNotes(''); setEditingOrderId(null); setSearchQuery(''); }
  function adjustQuantity(itemId: string, delta: number) { setQuantities((current) => ({ ...current, [itemId]: Math.max(0, (current[itemId] ?? 0) + delta) })); }

  function startEditOrder(order: RestaurantOrder) {
    if (!editableStatuses.includes(order.status as (typeof editableStatuses)[number])) { setError('Order can only be edited before kitchen starts preparing'); return; }
    const quantityMap: Record<string, number> = {};
    order.items.forEach((item) => { if (item.menuItemId) quantityMap[item.menuItemId] = item.quantity; });
    setQuantities(quantityMap);
    setItemNotes({});
    setNotes(order.notes ?? '');
    setEditingOrderId(order._id);
    setSelectedOrderId(order._id);
    setSelectedTable(null);
    setActiveTab('take');
  }

  async function sendOrder() {
    if (!token || !canSendOrder) return;
    setIsSaving(true); setError(null); setSuccess(null);
    try {
      if (editingOrderId) {
        await updateOrder(token, editingOrderId, { notes: notes.trim() || undefined, items: orderItems });
        setSuccess('Order updated');
      } else if (selectedTable) {
        await createOrder(token, { tableId: selectedTable._id, tableNumber: selectedTable.tableNumber, notes: notes.trim() || undefined, items: orderItems });
        setSuccess('Order sent to kitchen');
      }
      resetDraft(); await loadData();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save order');
    } finally { setIsSaving(false); }
  }

  async function markItemServed(order: RestaurantOrder, itemIndex: number) {
    if (!token) return;
    await updateOrderItemStatus(token, order._id, itemIndex, 'served');
    await loadData();
  }
  async function cancelOrder(order: RestaurantOrder) { if (!token) return; await updateOrderStatus(token, order._id, 'cancelled'); await loadData(); }

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={loadData} />} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text variant="headlineMedium" style={styles.title}>Orders</Text>
          </View>
        </View>
        <Chip icon={isConnected ? 'wifi' : 'wifi-off'} style={isConnected ? styles.successChip : styles.errorChip}>{isConnected ? 'Live' : 'Offline'}</Chip>
        {lastOrderEvent?.order ? <Chip icon="bell" onClose={clearLastOrderEvent} style={styles.infoChip}>Table {tableCode(lastOrderEvent.order.tableNumber)} - {statusMeta[lastOrderEvent.order.status].label}</Chip> : null}
        {success ? <Chip icon="check-circle" style={styles.successChip}>{success}</Chip> : null}
        {error ? <Chip icon="alert-circle" onClose={() => setError(null)} style={styles.errorChip}>{error}</Chip> : null}

        <View style={styles.segmentedControl}>
          <Button mode={activeTab === 'active' ? 'contained' : 'outlined'} onPress={() => setActiveTab('active')} style={styles.segmentButton}>
            Active Orders
          </Button>
          <Button mode={activeTab === 'take' ? 'contained' : 'outlined'} onPress={() => setActiveTab('take')} style={styles.segmentButton}>
            Take Order
          </Button>
        </View>

        {activeTab === 'active' ? (
        <Surface elevation={2} style={styles.activeSection}>
          <View style={styles.sectionHeader}>
            <Text variant="titleLarge" style={styles.sectionTitle}>Active table orders</Text>
            <Chip compact>{activeOrders.length}</Chip>
          </View>
          {activeOrders.length === 0 ? <Text style={styles.mutedText}>No active orders yet.</Text> : activeOrders.map((order) => {
            const meta = statusMeta[order.status];
            const isSelected = selectedOrderId === order._id;
            const readyItems = order.items
              .map((item, index) => ({ item, index, status: itemStatus(item.status, order.status) }))
              .filter(({ status }) => status === 'ready');
            return (
              <Surface key={order._id} elevation={0} style={[styles.activeOrderCard, isSelected && styles.selectedOrder]}>
                <View style={styles.orderTop}>
                  <View style={styles.tableBadge}>
                    <Text style={styles.tableBadgeLabel}>Table</Text>
                    <Text numberOfLines={1} adjustsFontSizeToFit style={styles.tableBadgeText}>{tableCode(order.tableNumber)}</Text>
                  </View>
                  <View style={styles.orderInfo}>
                    <Text style={styles.orderTitle}>Table {tableCode(order.tableNumber)}</Text>
                    <Text style={styles.mutedText}>{order.items.length} lines | {order.total}</Text>
                  </View>
                  <Chip compact style={{ backgroundColor: meta.background }} textStyle={{ color: meta.text }}>{meta.label}</Chip>
                </View>
                <Text style={styles.orderItemsPreview}>{order.items.map((item) => `${item.quantity}x ${item.name}`).join(', ')}</Text>
                {readyItems.length > 0 ? (
                  <View style={styles.readyServeBox}>
                    {readyItems.map(({ item, index }) => (
                      <View key={`${item.name}-${index}`} style={styles.readyServeRow}>
                        <View style={styles.readyServeText}>
                          <Text style={styles.readyServeTitle}>{item.quantity}x {item.name}</Text>
                          <Text style={styles.mutedText}>Ready for table</Text>
                        </View>
                        <Button mode="contained" icon="check" onPress={() => markItemServed(order, index)}>Serve</Button>
                      </View>
                    ))}
                  </View>
                ) : null}
                <View style={styles.cardActionRow}>
                  <Button compact mode="text" onPress={() => setSelectedOrderId(isSelected ? null : order._id)}>{isSelected ? 'Hide details' : 'View details'}</Button>
                  {readyItems.length > 0 ? <Chip compact icon="bell-ring" style={styles.readyChip}>{readyItems.length} ready</Chip> : null}
                </View>
                {isSelected ? (
                  <View style={styles.detailBox}>
                    <Divider />
                    {order.items.map((item, index) => {
                      const status = itemStatus(item.status, order.status);
                      const meta = itemStatusMeta[status];
                      return (
                        <View key={`${item.name}-${index}`} style={styles.activeItemRow}>
                          <View style={styles.activeItemInfo}>
                            <Text style={styles.itemText}>{item.quantity}x {item.name}</Text>
                            <Text style={styles.mutedText}>{item.price * item.quantity}</Text>
                          </View>
                          <Chip compact style={{ backgroundColor: meta.background }} textStyle={{ color: meta.text }}>{meta.label}</Chip>
                          {status === 'ready' ? (
                            <Button compact mode="contained" icon="check" onPress={() => markItemServed(order, index)}>Serve</Button>
                          ) : null}
                        </View>
                      );
                    })}
                    {order.notes ? <Text style={styles.mutedText}>Note: {order.notes}</Text> : null}
                    <View style={styles.actionRow}>
                      {order.status === 'sent_to_kitchen' ? <Button compact mode="outlined" icon="pencil" onPress={() => startEditOrder(order)}>Edit</Button> : null}
                      {order.status === 'sent_to_kitchen' ? <Button compact mode="outlined" icon="cancel" onPress={() => cancelOrder(order)}>Cancel</Button> : null}
                    </View>
                  </View>
                ) : null}
              </Surface>
            );
          })}
        </Surface>
        ) : null}

        {activeTab === 'take' ? (
        <>
        <View style={styles.orderHero}>
          <View style={styles.orderHeroTop}>
            <View style={styles.heroCopy}>
              <Text style={styles.heroEyebrow}>{isEditingOrder ? 'Update order' : 'New table order'}</Text>
              <Text variant="headlineSmall" style={styles.heroTitle}>{selectedTable ? `Table ${tableCode(selectedTable.tableNumber)}` : isEditingOrder ? 'Editing order' : 'Choose table'}</Text>
            </View>
            {!isEditingOrder ? (
              <Menu
                visible={tableMenuVisible}
                onDismiss={() => setTableMenuVisible(false)}
                anchor={<Button mode="contained" icon="table-chair" onPress={() => setTableMenuVisible(true)}>{selectedTable ? 'Change' : 'Select'}</Button>}
              >
                {tables.map((table) => (
                  <Menu.Item key={table._id} title={`Table ${tableCode(table.tableNumber)} - ${table.floor}`} onPress={() => { setSelectedTable(table); setTableMenuVisible(false); }} />
                ))}
              </Menu>
            ) : <Chip icon="pencil" style={styles.heroChip}>Editing</Chip>}
          </View>
          <Searchbar
            placeholder="Search dishes"
            value={searchQuery}
            onChangeText={setSearchQuery}
            style={styles.searchBar}
            inputStyle={styles.searchInput}
          />
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <Chip selected={!selectedCategory} onPress={() => setSelectedCategory(null)} style={styles.categoryChip}>All</Chip>
          {categories.map((category) => (
            <Chip key={category._id} selected={selectedCategory === category.name} onPress={() => setSelectedCategory(category.name)} style={styles.categoryChip}>
              {category.name}
            </Chip>
          ))}
        </ScrollView>

        <View style={styles.menuList}>
          {visibleMenuItems.length === 0 ? (
            <Surface elevation={1} style={styles.emptyMenuCard}>
              <Text style={styles.sectionTitle}>No dishes found</Text>
              <Text style={styles.mutedText}>Try another category or search term.</Text>
            </Surface>
          ) : visibleMenuItems.map((item) => {
            const quantity = quantities[item._id] ?? 0;
            return (
              <Surface key={item._id} elevation={2} style={[styles.menuItemCard, quantity > 0 && styles.selectedMenuItem]}>
                <View style={styles.itemBody}>
                  <Chip compact style={styles.itemCategoryChip}>{item.category}</Chip>
                  <Text variant="titleMedium" style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.priceText}>Rs {item.price}</Text>
                  <View style={styles.quantityRow}>
                    {quantity > 0 ? (
                      <>
                        <Button compact mode="outlined" onPress={() => adjustQuantity(item._id, -1)} style={styles.qtyButton}>-</Button>
                        <Text style={styles.quantityText}>{quantity}</Text>
                      </>
                    ) : null}
                    <Button compact mode={quantity > 0 ? 'contained' : 'outlined'} onPress={() => adjustQuantity(item._id, 1)} style={styles.addButton}>
                      {quantity > 0 ? '+' : 'Add'}
                    </Button>
                  </View>
                  {quantity > 0 ? (
                    <TextInput
                      label="Small note"
                      value={itemNotes[item._id] ?? ''}
                      onChangeText={(value) => setItemNotes((current) => ({ ...current, [item._id]: value }))}
                      mode="outlined"
                      dense
                    />
                  ) : null}
                </View>
                <View style={styles.itemImageWrap}>
                  {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={styles.itemImage} /> : <View style={styles.imagePlaceholder}><Text style={styles.placeholderText}>Menu</Text></View>}
                </View>
              </Surface>
            );
          })}
        </View>

        <Surface elevation={1} style={styles.noteCard}>
          <TextInput label="Order note" value={notes} onChangeText={setNotes} mode="outlined" multiline />
        </Surface>

        {orderItems.length > 0 ? (
          <Surface elevation={3} style={styles.cartBar}>
            <View style={styles.cartTop}>
              <View>
                <Text style={styles.cartTitle}>{itemCount} items added</Text>
                <Text style={styles.mutedText}>{selectedTable ? `Table ${tableCode(selectedTable.tableNumber)}` : isEditingOrder ? 'Editing' : 'Select table'}</Text>
              </View>
              <Text style={styles.cartTotal}>{total}</Text>
            </View>
            <View style={styles.cartItems}>
              {orderItems.slice(0, 4).map((item, index) => <Text key={`${item.name}-${index}`} style={styles.cartItem}>{item.quantity}x {item.name}</Text>)}
              {orderItems.length > 4 ? <Text style={styles.mutedText}>+{orderItems.length - 4} more</Text> : null}
            </View>
            <View style={styles.actionRow}>
              <Button mode="outlined" onPress={resetDraft}>Clear</Button>
              <Button mode="contained" loading={isSaving} disabled={!canSendOrder} onPress={sendOrder} contentStyle={styles.submitButton}>{isEditingOrder ? 'Save order' : 'Send to kitchen'}</Button>
            </View>
          </Surface>
        ) : null}
        </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  headerText: { flex: 1, gap: spacing.xs },
  title: { color: colors.text, fontWeight: '800' },
  sectionTitle: { color: colors.text, fontWeight: '800' },
  mutedText: { color: colors.textMuted, lineHeight: 21 },
  segmentedControl: { flexDirection: 'row', gap: spacing.sm },
  segmentButton: { flex: 1 },
  activeSection: { borderRadius: 22, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surface },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  card: { borderRadius: 22, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surface },
  controlButton: { height: 48, justifyContent: 'flex-start' },
  submitButton: { minHeight: 46 },
  successChip: { backgroundColor: '#DCFCE7' },
  errorChip: { backgroundColor: '#FEE2E2' },
  infoChip: { backgroundColor: colors.primarySoft },
  readyChip: { backgroundColor: '#DCFCE7' },
  orderHero: { borderRadius: 26, padding: spacing.lg, gap: spacing.md, backgroundColor: '#101827' },
  orderHeroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroCopy: { flex: 1 },
  heroEyebrow: { color: '#BFDBFE', fontWeight: '800' },
  heroTitle: { color: colors.surface, fontWeight: '900' },
  heroChip: { backgroundColor: '#DBEAFE' },
  searchBar: { borderRadius: 16, backgroundColor: colors.surface },
  searchInput: { minHeight: 0 },
  filterRow: { gap: spacing.sm, paddingRight: spacing.lg },
  categoryChip: { backgroundColor: colors.surface },
  menuList: { gap: spacing.md },
  emptyMenuCard: { borderRadius: 22, padding: spacing.lg, gap: spacing.xs, backgroundColor: colors.surface },
  menuItemCard: { flexDirection: 'row', borderRadius: 24, padding: spacing.md, gap: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  selectedMenuItem: { borderColor: colors.primary, backgroundColor: '#F8FBFF' },
  itemImageWrap: { width: 118, gap: spacing.sm },
  itemImage: { width: 118, height: 118, borderRadius: 20, backgroundColor: colors.primarySoft },
  imagePlaceholder: { width: 118, height: 118, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  placeholderText: { color: colors.textMuted, fontWeight: '800' },
  itemBody: { flex: 1, gap: spacing.sm },
  itemCategoryChip: { alignSelf: 'flex-start', backgroundColor: '#FFF7ED' },
  itemName: { color: colors.text, fontWeight: '900' },
  priceText: { color: colors.text, fontSize: 18, fontWeight: '900' },
  quantityRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  quantityText: { minWidth: 28, textAlign: 'center', color: colors.text, fontSize: 18, fontWeight: '900' },
  qtyButton: { minWidth: 42 },
  addButton: { minWidth: 72 },
  noteCard: { borderRadius: 20, padding: spacing.md, backgroundColor: colors.surface },
  actionRow: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: spacing.sm },
  cardActionRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: spacing.sm },
  activeOrderCard: { borderRadius: 18, padding: spacing.md, gap: spacing.sm, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: colors.border },
  selectedOrder: { borderColor: colors.primary },
  orderTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tableBadge: { width: 66, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, paddingHorizontal: spacing.xs },
  tableBadgeLabel: { color: colors.surface, fontWeight: '800', fontSize: 11, lineHeight: 13, opacity: 0.9 },
  tableBadgeText: { color: colors.surface, fontWeight: '900', fontSize: 19, maxWidth: 52 },
  orderInfo: { flex: 1, gap: spacing.xs },
  orderTitle: { color: colors.text, fontWeight: '800' },
  orderItemsPreview: { color: colors.textMuted, lineHeight: 20 },
  readyServeBox: { gap: spacing.sm, borderRadius: 16, padding: spacing.sm, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#86EFAC' },
  readyServeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  readyServeText: { flex: 1 },
  readyServeTitle: { color: colors.text, fontWeight: '900' },
  detailBox: { gap: spacing.sm, paddingTop: spacing.sm },
  activeItemRow: { borderRadius: 14, padding: spacing.sm, gap: spacing.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  activeItemInfo: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  itemText: { color: colors.text, fontWeight: '700' },
  cartBar: { borderRadius: 22, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary },
  cartTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  cartTitle: { color: colors.text, fontSize: 18, fontWeight: '900' },
  cartTotal: { color: colors.primary, fontSize: 22, fontWeight: '900' },
  cartItems: { gap: spacing.xs },
  cartItem: { color: colors.text, fontWeight: '700' },
});
