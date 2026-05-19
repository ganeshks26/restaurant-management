import { useCallback, useEffect, useMemo, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, HelperText, Menu, Surface, Switch, Text, TextInput } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { useAuth } from '@/features/auth/context/AuthContext';
import { createTable, deleteTable, getTables, updateTable, type RestaurantTable, type TableStatus } from '@/features/tables/api/tablesApi';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

const tableStatuses: TableStatus[] = ['available', 'occupied', 'reserved', 'cleaning'];

const statusLabels: Record<TableStatus, string> = {
  available: 'Available',
  occupied: 'Occupied',
  reserved: 'Reserved',
  cleaning: 'Cleaning',
};

const statusColors: Record<TableStatus, { background: string; text: string }> = {
  available: { background: '#DCFCE7', text: '#166534' },
  occupied: { background: '#DBEAFE', text: '#1D4ED8' },
  reserved: { background: '#EDE9FE', text: '#6D28D9' },
  cleaning: { background: '#FEF3C7', text: '#92400E' },
};

type TableFormState = {
  tableNumber: string;
  capacity: string;
  floor: string;
  section: string;
  status: TableStatus;
  isActive: boolean;
};

function canManageTables(role?: string) {
  return role === 'owner' || role === 'manager';
}

function initialFormState(): TableFormState {
  return {
    tableNumber: '',
    capacity: '2',
    floor: 'Ground Floor',
    section: '',
    status: 'available',
    isActive: true,
  };
}

function formStateFromTable(table: RestaurantTable): TableFormState {
  return {
    tableNumber: table.tableNumber,
    capacity: String(table.capacity),
    floor: table.floor,
    section: table.section ?? '',
    status: table.status,
    isActive: table.isActive,
  };
}

export function TablesScreen() {
  const { employee, token } = useAuth();
  const navigation = useNavigation<any>();
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [selectedStatus, setSelectedStatus] = useState<TableStatus | null>(null);
  const [selectedFloor, setSelectedFloor] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingTable, setEditingTable] = useState<RestaurantTable | null>(null);
  const [statusMenuVisible, setStatusMenuVisible] = useState(false);
  const [form, setForm] = useState<TableFormState>(initialFormState);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const canManage = canManageTables(employee?.role);
  const floors = useMemo(() => Array.from(new Set(tables.map((table) => table.floor))).sort(), [tables]);
  const visibleTables = useMemo(() => {
    return tables.filter((table) => {
      if (selectedStatus && table.status !== selectedStatus) {
        return false;
      }

      if (selectedFloor && table.floor !== selectedFloor) {
        return false;
      }

      return true;
    });
  }, [selectedFloor, selectedStatus, tables]);
  const statusCounts = useMemo(() => {
    return tables.reduce<Record<TableStatus, number>>(
      (result, table) => {
        result[table.status] += 1;
        return result;
      },
      { available: 0, occupied: 0, reserved: 0, cleaning: 0 },
    );
  }, [tables]);
  const groupedTables = useMemo(() => {
    const groups = visibleTables.reduce<Record<string, RestaurantTable[]>>((result, table) => {
      const sectionName = table.section ? `${table.floor} - ${table.section}` : table.floor;
      result[sectionName] = [...(result[sectionName] ?? []), table];
      return result;
    }, {});

    return Object.entries(groups).map(([section, sectionTables]) => ({
      section,
      tables: sectionTables.sort((first, second) => first.tableNumber.localeCompare(second.tableNumber, undefined, { numeric: true })),
    }));
  }, [visibleTables]);

  const canSave = form.tableNumber.trim().length > 0 && form.floor.trim().length > 0 && Number(form.capacity) >= 1 && !isSaving;

  const loadTables = useCallback(async () => {
    if (!token) {
      return;
    }

    setIsRefreshing(true);
    try {
      const response = await getTables(token);
      setTables(response.data);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load tables');
    } finally {
      setIsRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    loadTables();
  }, [loadTables]);

  function updateForm<TField extends keyof TableFormState>(field: TField, value: TableFormState[TField]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function openCreateForm() {
    setEditingTable(null);
    setForm(initialFormState());
    setError(null);
    setSuccess(null);
    setShowForm(true);
  }

  function openEditForm(table: RestaurantTable) {
    setEditingTable(table);
    setForm(formStateFromTable(table));
    setError(null);
    setSuccess(null);
    setShowForm(true);
  }

  function startOrderForTable(table: RestaurantTable) {
    navigation.navigate('Orders', { tableId: table._id, tableNumber: table.tableNumber });
  }

  function closeForm() {
    setShowForm(false);
    setEditingTable(null);
    setStatusMenuVisible(false);
    setForm(initialFormState());
    setError(null);
  }

  async function handleSave() {
    if (!token || !canSave) {
      return;
    }

    setError(null);
    setSuccess(null);
    setIsSaving(true);

    try {
      const payload = {
        tableNumber: form.tableNumber.trim(),
        capacity: Number(form.capacity),
        floor: form.floor.trim(),
        section: form.section.trim() || undefined,
        status: form.status,
        isActive: form.isActive,
      };

      if (editingTable) {
        await updateTable(token, editingTable._id, payload);
        setSuccess('Table updated');
      } else {
        await createTable(token, payload);
        setSuccess('Table created');
      }

      closeForm();
      await loadTables();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save table');
    } finally {
      setIsSaving(false);
    }
  }

  function confirmDeleteTable(table: RestaurantTable) {
    Alert.alert(
      'Delete table?',
      `Table ${table.tableNumber} will be removed from the seating board.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void handleDeleteTable(table) },
      ],
    );
  }

  async function handleDeleteTable(table: RestaurantTable) {
    if (!token) {
      return;
    }

    setError(null);
    setSuccess(null);

    try {
      await deleteTable(token, table._id);
      setSuccess('Table deleted');
      await loadTables();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete table');
    }
  }

  return (
    <Screen padded={false}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={loadTables} />}
        keyboardShouldPersistTaps="handled"
      >
        <Surface elevation={0} style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.headerText}>
              <Text style={styles.heroEyebrow}>Table setup</Text>
              <Text variant="headlineMedium" style={styles.heroTitle}>Floor plan</Text>
            </View>
            {canManage ? (
              <Button mode="contained" icon={showForm ? 'close' : 'plus'} onPress={showForm ? closeForm : openCreateForm}>
                {showForm ? 'Close' : 'Add table'}
              </Button>
            ) : null}
          </View>
          <View style={styles.heroStats}>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{tables.length}</Text><Text style={styles.heroStatLabel}>Tables</Text></View>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{statusCounts.available}</Text><Text style={styles.heroStatLabel}>Available</Text></View>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{statusCounts.occupied}</Text><Text style={styles.heroStatLabel}>Occupied</Text></View>
          </View>
        </Surface>

        {!canManage ? <Chip icon="eye" style={styles.infoChip}>Read-only table view</Chip> : null}
        {success ? <Chip icon="check-circle" style={styles.successChip}>{success}</Chip> : null}
        {!showForm && error ? <Chip icon="alert-circle" style={styles.errorChip}>{error}</Chip> : null}

        <View style={styles.statusBoard}>
          {tableStatuses.map((status) => (
            <View key={status} style={styles.statusTile}>
              <View style={[styles.statusDot, { backgroundColor: statusColors[status].text }]} />
              <Text style={styles.statusCount}>{statusCounts[status]}</Text>
              <Text style={styles.statusLabel}>{statusLabels[status]}</Text>
            </View>
          ))}
        </View>

        {showForm ? (
          <Surface elevation={2} style={styles.formCard}>
            <Text variant="titleLarge" style={styles.sectionTitle}>{editingTable ? 'Edit table' : 'Add table'}</Text>
            <TextInput label="Table number" value={form.tableNumber} onChangeText={(value) => updateForm('tableNumber', value)} mode="outlined" />
            <TextInput label="Capacity" value={form.capacity} onChangeText={(value) => updateForm('capacity', value)} keyboardType="number-pad" mode="outlined" />
            <TextInput label="Floor" value={form.floor} onChangeText={(value) => updateForm('floor', value)} mode="outlined" />
            <TextInput label="Section" value={form.section} onChangeText={(value) => updateForm('section', value)} mode="outlined" />
            <Menu
              visible={statusMenuVisible}
              onDismiss={() => setStatusMenuVisible(false)}
              anchor={
                <Button mode="outlined" icon="table-chair" contentStyle={styles.statusButton} onPress={() => setStatusMenuVisible(true)}>
                  Status: {statusLabels[form.status]}
                </Button>
              }
            >
              {tableStatuses.map((status) => (
                <Menu.Item
                  key={status}
                  title={statusLabels[status]}
                  onPress={() => {
                    updateForm('status', status);
                    setStatusMenuVisible(false);
                  }}
                />
              ))}
            </Menu>
            <View style={styles.switchRow}>
              <View style={styles.switchText}>
                <Text variant="titleSmall" style={styles.label}>Active table</Text>
              </View>
              <Switch value={form.isActive} onValueChange={(value) => updateForm('isActive', value)} />
            </View>
            <HelperText type="error" visible={Boolean(error)}>{error}</HelperText>
            <Button mode="contained" loading={isSaving} disabled={!canSave} onPress={handleSave} contentStyle={styles.submitButton}>
              {editingTable ? 'Save changes' : 'Create table'}
            </Button>
          </Surface>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <Chip selected={!selectedFloor} onPress={() => setSelectedFloor(null)}>All floors</Chip>
          {floors.map((floor) => (
            <Chip key={floor} selected={selectedFloor === floor} onPress={() => setSelectedFloor(floor)}>{floor}</Chip>
          ))}
        </ScrollView>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <Chip selected={!selectedStatus} onPress={() => setSelectedStatus(null)}>All status</Chip>
          {tableStatuses.map((status) => (
            <Chip key={status} selected={selectedStatus === status} onPress={() => setSelectedStatus(status)}>{statusLabels[status]}</Chip>
          ))}
        </ScrollView>

        <View style={styles.floorBoard}>
          {visibleTables.length === 0 ? (
            <Surface elevation={1} style={styles.emptyCard}>
              <Text variant="titleMedium" style={styles.sectionTitle}>No tables found</Text>
            </Surface>
          ) : (
            groupedTables.map((group) => (
              <Surface key={group.section} elevation={1} style={styles.sectionBoard}>
                <View style={styles.sectionHeader}>
                  <View>
                    <Text variant="titleMedium" style={styles.sectionTitle}>{group.section}</Text>
                    <Text style={styles.mutedText}>{group.tables.length} tables</Text>
                  </View>
                  <MaterialCommunityIcons name="floor-plan" color={colors.textMuted} size={24} />
                </View>
                <View style={styles.tileGrid}>
                  {group.tables.map((table) => (
                    <Surface key={table._id} elevation={0} style={[styles.tableTile, tileSizeStyle(table.capacity), !table.isActive && styles.inactiveCard]}>
                      <View style={styles.seatRow}>
                        {renderSeats(table.capacity, 'top')}
                      </View>
                      <View style={styles.tableBodyRow}>
                        <View style={styles.sideSeats}>{renderSeats(table.capacity, 'left')}</View>
                        <View style={styles.tableShape}>
                          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.tableNumber}>
                            {table.tableNumber}
                          </Text>
                          <Text style={styles.capacityText}>{table.capacity} seats</Text>
                        </View>
                        <View style={styles.sideSeats}>{renderSeats(table.capacity, 'right')}</View>
                      </View>
                      <View style={styles.seatRow}>
                        {renderSeats(table.capacity, 'bottom')}
                      </View>
                      <View style={styles.tileMetaRow}>
                        <View style={[styles.statusDot, { backgroundColor: statusColors[table.status].text }]} />
                        <Text style={styles.tileStatusText}>{statusLabels[table.status]}</Text>
                      </View>
                      {!table.isActive ? <Text style={styles.inactiveText}>Inactive</Text> : null}
                      <View style={styles.tileActions}>
                        {table.isActive ? (
                          <Button mode="contained-tonal" icon="silverware-fork-knife" compact onPress={() => startOrderForTable(table)}>
                            Order
                          </Button>
                        ) : null}
                        {canManage ? (
                          <Button mode="text" icon="pencil" compact onPress={() => openEditForm(table)}>
                            Edit
                          </Button>
                        ) : null}
                        {canManage ? (
                          <Button mode="text" icon="delete-outline" textColor={colors.danger} compact onPress={() => confirmDeleteTable(table)}>
                            Delete
                          </Button>
                        ) : null}
                      </View>
                    </Surface>
                  ))}
                </View>
              </Surface>
            ))
          )}
        </View>
      </ScrollView>
    </Screen>
  );
}

function tileSizeStyle(capacity: number) {
  if (capacity >= 6) {
    return styles.largeTableTile;
  }

  if (capacity <= 2) {
    return styles.smallTableTile;
  }

  return styles.mediumTableTile;
}

function seatCountForSide(capacity: number, side: 'top' | 'right' | 'bottom' | 'left') {
  if (capacity <= 2) {
    return side === 'top' || side === 'bottom' ? 1 : 0;
  }

  if (capacity <= 4) {
    return 1;
  }

  if (side === 'top' || side === 'bottom') {
    return capacity >= 8 ? 3 : 2;
  }

  return 1;
}

function renderSeats(capacity: number, side: 'top' | 'right' | 'bottom' | 'left') {
  return Array.from({ length: seatCountForSide(capacity, side) }).map((_, index) => (
    <View key={`${side}-${index}`} style={styles.seatDot} />
  ));
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  hero: { borderRadius: 28, padding: spacing.lg, gap: spacing.md, backgroundColor: '#111827' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroEyebrow: { color: '#BFDBFE', fontWeight: '900' },
  heroTitle: { color: colors.surface, fontWeight: '900' },
  heroStats: { flexDirection: 'row', gap: spacing.sm },
  heroStat: { flex: 1, borderRadius: 16, padding: spacing.sm, backgroundColor: 'rgba(255,255,255,0.1)' },
  heroStatValue: { color: colors.surface, fontSize: 22, fontWeight: '900' },
  heroStatLabel: { color: '#CBD5E1', fontSize: 11, fontWeight: '800' },
  headerText: {
    flex: 1,
    gap: spacing.xs,
  },
  title: {
    color: colors.text,
    fontWeight: '800',
  },
  sectionTitle: {
    color: colors.text,
    fontWeight: '800',
  },
  mutedText: {
    color: colors.textMuted,
    lineHeight: 21,
  },
  infoChip: {
    backgroundColor: colors.primarySoft,
  },
  successChip: {
    backgroundColor: '#DCFCE7',
  },
  errorChip: {
    backgroundColor: '#FEE2E2',
  },
  statusBoard: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  statusTile: {
    flex: 1,
    minHeight: 82,
    borderRadius: 18,
    padding: spacing.sm,
    gap: spacing.xs,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  statusCount: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '900',
  },
  statusLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
  },
  formCard: {
    borderRadius: 24,
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  statusButton: {
    height: 48,
    justifyContent: 'flex-start',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  switchText: {
    flex: 1,
  },
  label: {
    color: colors.text,
  },
  submitButton: {
    height: 50,
  },
  filterRow: {
    gap: spacing.sm,
    paddingRight: spacing.lg,
  },
  floorBoard: {
    gap: spacing.md,
  },
  sectionBoard: {
    borderRadius: 24,
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tileGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  tableTile: {
    borderRadius: 24,
    padding: spacing.sm,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: '#F8FAFC',
  },
  smallTableTile: {
    width: 138,
  },
  mediumTableTile: {
    width: 150,
  },
  largeTableTile: {
    width: '100%',
  },
  tableNumber: {
    color: colors.text,
    fontSize: 23,
    fontWeight: '900',
  },
  tableBodyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  tableShape: {
    minWidth: 82,
    minHeight: 68,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  capacityText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '800',
  },
  seatRow: {
    minHeight: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.xs,
  },
  sideSeats: {
    width: 12,
    gap: spacing.xs,
    alignItems: 'center',
  },
  seatDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#CBD5E1',
  },
  tileMetaRow: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: 999,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.xs,
  },
  tileStatusText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '900',
  },
  inactiveCard: {
    opacity: 0.58,
  },
  inactiveText: {
    textAlign: 'center',
    color: colors.danger,
    fontWeight: '800',
  },
  tileActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  emptyCard: {
    width: '100%',
    borderRadius: 20,
    padding: spacing.lg,
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
});
