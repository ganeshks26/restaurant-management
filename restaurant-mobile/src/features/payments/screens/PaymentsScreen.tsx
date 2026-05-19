import { useCallback, useEffect, useMemo, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Image, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, HelperText, Menu, Surface, Switch, Text, TextInput } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { useAuth } from '@/features/auth/context/AuthContext';
import {
  createPaymentQr,
  deletePaymentQr,
  getOpenBillTables,
  getPaymentQrs,
  payBill,
  previewBill,
  updatePaymentQr,
  type BillPreview,
  type DiscountType,
  type OpenBillTable,
  type PaymentMethod,
  type PaymentQr,
} from '@/features/payments/api/paymentsApi';
import { uploadImage } from '@/features/uploads/api/uploadsApi';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

type QrForm = {
  label: string;
  imageUrl: string;
  isDefault: boolean;
  isActive: boolean;
};

const discountTypes: Array<{ value: DiscountType; label: string }> = [
  { value: 'none', label: 'No discount' },
  { value: 'flat', label: 'Flat' },
  { value: 'percent', label: 'Percent' },
];

const paymentMethods: Array<{ value: PaymentMethod; label: string }> = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
];

const paymentMethodIcons: Record<PaymentMethod, React.ComponentProps<typeof MaterialCommunityIcons>['name']> = {
  cash: 'cash',
  upi: 'qrcode-scan',
  card: 'credit-card-outline',
};

function money(value: number) {
  return `Rs ${value.toLocaleString('en-IN')}`;
}

function initialQrForm(): QrForm {
  return { label: '', imageUrl: '', isDefault: false, isActive: true };
}

function qrFormFromValue(qr: PaymentQr): QrForm {
  return { label: qr.label, imageUrl: qr.imageUrl, isDefault: qr.isDefault, isActive: qr.isActive };
}

function canUsePayments(role?: string) {
  return role === 'owner' || role === 'manager' || role === 'cashier';
}

function canManageQrs(role?: string) {
  return role === 'owner' || role === 'manager';
}

export function PaymentsScreen() {
  const { employee, token } = useAuth();
  const [openTables, setOpenTables] = useState<OpenBillTable[]>([]);
  const [qrs, setQrs] = useState<PaymentQr[]>([]);
  const [selectedTable, setSelectedTable] = useState<OpenBillTable | null>(null);
  const [preview, setPreview] = useState<BillPreview | null>(null);
  const [discountType, setDiscountType] = useState<DiscountType>('none');
  const [discountValue, setDiscountValue] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [selectedQrId, setSelectedQrId] = useState<string | undefined>();
  const [showTableMenu, setShowTableMenu] = useState(false);
  const [showDiscountMenu, setShowDiscountMenu] = useState(false);
  const [showQrMenu, setShowQrMenu] = useState(false);
  const [showQrForm, setShowQrForm] = useState(false);
  const [editingQr, setEditingQr] = useState<PaymentQr | null>(null);
  const [qrForm, setQrForm] = useState<QrForm>(initialQrForm);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isAllowed = canUsePayments(employee?.role);
  const manageQrs = canManageQrs(employee?.role);
  const activeQrs = useMemo(() => qrs.filter((qr) => qr.isActive), [qrs]);
  const selectedQr = useMemo(() => activeQrs.find((qr) => qr._id === selectedQrId) ?? activeQrs.find((qr) => qr.isDefault) ?? activeQrs[0], [activeQrs, selectedQrId]);
  const canPay = Boolean(preview && selectedTable?.tableId && preview.orders.length > 0 && !isSaving && (paymentMethod !== 'upi' || selectedQr));
  const qrFormValid = qrForm.label.trim().length > 0 && qrForm.imageUrl.trim().length > 0 && !isSaving;

  const loadData = useCallback(async () => {
    if (!token || !isAllowed) return;
    setIsRefreshing(true);
    try {
      const [tableResponse, qrResponse] = await Promise.all([getOpenBillTables(token), getPaymentQrs(token)]);
      setOpenTables(tableResponse.data);
      setQrs(qrResponse.data);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load payments');
    } finally {
      setIsRefreshing(false);
    }
  }, [isAllowed, token]);

  useEffect(() => { loadData(); }, [loadData]);
  useEffect(() => {
    const defaultQr = activeQrs.find((qr) => qr.isDefault) ?? activeQrs[0];
    if (!selectedQrId && defaultQr) {
      setSelectedQrId(defaultQr._id);
    }
  }, [activeQrs, selectedQrId]);

  async function loadPreview(table = selectedTable, nextDiscountType = discountType, nextDiscountValue = discountValue) {
    if (!token || !table?.tableId) return;
    try {
      const response = await previewBill(token, {
        tableId: table.tableId,
        discountType: nextDiscountType,
        discountValue: Number(nextDiscountValue) || 0,
      });
      setPreview(response.data);
      setError(null);
    } catch (previewError) {
      setError(previewError instanceof Error ? previewError.message : 'Unable to preview bill');
    }
  }

  function selectTable(table: OpenBillTable) {
    setSelectedTable(table);
    setShowTableMenu(false);
    setSuccess(null);
    void loadPreview(table);
  }

  function selectDiscount(type: DiscountType) {
    setDiscountType(type);
    setShowDiscountMenu(false);
    void loadPreview(selectedTable, type, discountValue);
  }

  function updateDiscount(value: string) {
    setDiscountValue(value);
    void loadPreview(selectedTable, discountType, value);
  }

  function openQrForm(qr?: PaymentQr) {
    setEditingQr(qr ?? null);
    setQrForm(qr ? qrFormFromValue(qr) : initialQrForm());
    setShowQrForm(true);
    setError(null);
    setSuccess(null);
  }

  function closeQrForm() {
    setEditingQr(null);
    setQrForm(initialQrForm());
    setShowQrForm(false);
  }

  async function pickQrImage() {
    if (!token) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (permission.status !== 'granted') {
      setError('Photo permission required');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
    });

    if (result.canceled) return;

    const asset = result.assets[0];
    if (!asset.base64) {
      setError('Unable to upload QR');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const response = await uploadImage(token, {
        folder: 'payment-qrs',
        dataUri: `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`,
      });
      setQrForm((current) => ({ ...current, imageUrl: response.data.url }));
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload QR');
    } finally {
      setIsSaving(false);
    }
  }

  async function saveQr() {
    if (!token || !qrFormValid) return;
    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const payload = {
        label: qrForm.label.trim(),
        imageUrl: qrForm.imageUrl.trim(),
        isDefault: qrForm.isDefault,
        isActive: qrForm.isActive,
      };
      if (editingQr) {
        await updatePaymentQr(token, editingQr._id, payload);
        setSuccess('QR updated');
      } else {
        await createPaymentQr(token, payload);
        setSuccess('QR added');
      }
      closeQrForm();
      await loadData();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save QR');
    } finally {
      setIsSaving(false);
    }
  }

  function confirmDeleteQr(qr: PaymentQr) {
    Alert.alert('Delete QR?', qr.label, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void removeQr(qr) },
    ]);
  }

  async function removeQr(qr: PaymentQr) {
    if (!token) return;
    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await deletePaymentQr(token, qr._id);
      if (selectedQrId === qr._id) {
        setSelectedQrId(undefined);
      }
      setSuccess('QR deleted');
      await loadData();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete QR');
    } finally {
      setIsSaving(false);
    }
  }

  async function markPaid() {
    if (!token || !selectedTable?.tableId || !canPay) return;
    setIsSaving(true);
    setError(null);
    setSuccess(null);
    try {
      await payBill(token, {
        tableId: selectedTable.tableId,
        discountType,
        discountValue: Number(discountValue) || 0,
        paymentMethod,
        paymentQrId: paymentMethod === 'upi' ? selectedQr?._id : undefined,
      });
      setSuccess(`Table ${selectedTable.tableNumber} paid`);
      setSelectedTable(null);
      setPreview(null);
      setDiscountType('none');
      setDiscountValue('0');
      setPaymentMethod('cash');
      await loadData();
    } catch (payError) {
      setError(payError instanceof Error ? payError.message : 'Unable to mark paid');
    } finally {
      setIsSaving(false);
    }
  }

  if (!isAllowed) {
    return (
      <Screen>
        <Surface elevation={1} style={styles.card}>
          <Text variant="headlineSmall" style={styles.title}>Payment</Text>
          <Chip icon="lock" style={styles.errorChip}>Locked</Chip>
        </Surface>
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={loadData} />} keyboardShouldPersistTaps="handled">
        <Surface elevation={0} style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.heroCopy}>
              <Text style={styles.heroEyebrow}>Payment desk</Text>
              <Text variant="headlineMedium" style={styles.heroTitle}>Checkout</Text>
            </View>
            <Button mode="contained" icon="refresh" onPress={loadData} buttonColor={colors.surface} textColor={colors.text}>Refresh</Button>
          </View>
          <View style={styles.heroStats}>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{openTables.length}</Text><Text style={styles.heroStatLabel}>Open bills</Text></View>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{activeQrs.length}</Text><Text style={styles.heroStatLabel}>Active QR</Text></View>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{preview ? money(preview.total) : 'Rs 0'}</Text><Text style={styles.heroStatLabel}>Due now</Text></View>
          </View>
        </Surface>

        {success ? <Chip icon="check-circle" style={styles.successChip}>{success}</Chip> : null}
        {error ? <Chip icon="alert-circle" onClose={() => setError(null)} style={styles.errorChip}>{error}</Chip> : null}

        <Surface elevation={1} style={styles.checkoutCard}>
          <View style={styles.sectionHeader}>
            <View>
              <Text variant="titleLarge" style={styles.sectionTitle}>Bill table</Text>
              <Text style={styles.mutedText}>Select a served table to close</Text>
            </View>
            {selectedTable ? <Chip compact style={styles.infoChip}>Table {selectedTable.tableNumber}</Chip> : null}
          </View>
          <Menu
            visible={showTableMenu}
            onDismiss={() => setShowTableMenu(false)}
            anchor={<Button mode="outlined" icon="table-chair" contentStyle={styles.controlButton} onPress={() => setShowTableMenu(true)}>{selectedTable ? `Table ${selectedTable.tableNumber}` : 'Select table'}</Button>}
          >
            {openTables.map((table) => <Menu.Item key={table.tableId ?? table.tableNumber} title={`${table.tableNumber} - ${money(table.subtotal)}`} onPress={() => selectTable(table)} />)}
          </Menu>
          {openTables.length === 0 ? (
            <View style={styles.emptyBillBox}>
              <MaterialCommunityIcons name="receipt-text-check-outline" size={30} color={colors.textMuted} />
              <Text style={styles.mutedText}>No served bills</Text>
            </View>
          ) : null}
        </Surface>

        {preview ? (
          <Surface elevation={1} style={styles.totalCard}>
            <Text style={styles.totalLabel}>Total due</Text>
            <Text style={styles.totalValue}>{money(preview.total)}</Text>
            <Text style={styles.totalCaption}>Table {preview.table.tableNumber} • {preview.items.length} bill lines</Text>
          </Surface>
        ) : null}

        {preview ? (
          <Surface elevation={1} style={styles.card}>
            <View style={styles.sectionHeader}>
              <Text variant="titleLarge" style={styles.sectionTitle}>Bill items</Text>
              <Chip compact style={styles.neutralChip}>{preview.orders.length} orders</Chip>
            </View>
            {preview.items.map((item, index) => (
              <View key={`${item.name}-${index}`} style={styles.itemRow}>
                <View style={styles.itemText}>
                  <Text style={styles.itemName}>{item.quantity}x {item.name}</Text>
                  <Text style={styles.mutedText}>{money(item.price)}</Text>
                </View>
                <Text style={styles.itemTotal}>{money(item.total)}</Text>
              </View>
            ))}
          </Surface>
        ) : null}

        {preview ? (
          <Surface elevation={1} style={styles.card}>
            <Text variant="titleLarge" style={styles.sectionTitle}>Discount</Text>
            <View style={styles.row}>
              <Menu
                visible={showDiscountMenu}
                onDismiss={() => setShowDiscountMenu(false)}
                anchor={<Button mode="outlined" style={styles.flexButton} contentStyle={styles.controlButton} onPress={() => setShowDiscountMenu(true)}>{discountTypes.find((type) => type.value === discountType)?.label}</Button>}
              >
                {discountTypes.map((type) => <Menu.Item key={type.value} title={type.label} onPress={() => selectDiscount(type.value)} />)}
              </Menu>
              {discountType !== 'none' ? <TextInput style={styles.discountInput} label="Value" value={discountValue} onChangeText={updateDiscount} keyboardType="decimal-pad" mode="outlined" /> : null}
            </View>
          </Surface>
        ) : null}

        {preview ? (
          <Surface elevation={1} style={styles.card}>
            <Text variant="titleLarge" style={styles.sectionTitle}>Payment method</Text>
            <View style={styles.methodRow}>
              {paymentMethods.map((method) => (
                <Button
                  key={method.value}
                  mode={paymentMethod === method.value ? 'contained' : 'outlined'}
                  icon={paymentMethodIcons[method.value]}
                  onPress={() => setPaymentMethod(method.value)}
                  style={styles.methodButton}
                  contentStyle={styles.methodButtonContent}
                >
                  {method.label}
                </Button>
              ))}
            </View>

            {paymentMethod === 'upi' ? (
              <View style={styles.qrPayBox}>
                {selectedQr ? (
                  <>
                    <Image source={{ uri: selectedQr.imageUrl }} style={styles.qrImage} />
                    <Menu
                      visible={showQrMenu}
                      onDismiss={() => setShowQrMenu(false)}
                      anchor={<Button mode="outlined" onPress={() => setShowQrMenu(true)}>{selectedQr.label}</Button>}
                    >
                      {activeQrs.map((qr) => <Menu.Item key={qr._id} title={qr.label} onPress={() => { setSelectedQrId(qr._id); setShowQrMenu(false); }} />)}
                    </Menu>
                  </>
                ) : (
                  <Text style={styles.mutedText}>No active QR</Text>
                )}
              </View>
            ) : null}

            <View style={styles.summaryBox}>
              <SummaryRow label="Subtotal" value={money(preview.subtotal)} />
              <SummaryRow label="Discount" value={`-${money(preview.discountAmount)}`} />
              <SummaryRow label="Total" value={money(preview.total)} strong />
            </View>

            <Button mode="contained" icon="check-circle-outline" loading={isSaving} disabled={!canPay} onPress={markPaid} contentStyle={styles.submitButton}>
              Mark paid • {money(preview.total)}
            </Button>
          </Surface>
        ) : null}

        {manageQrs ? (
          <Surface elevation={1} style={styles.qrManagerCard}>
            <View style={styles.qrSectionHeader}>
              <View style={styles.qrSectionTitle}>
                <Text variant="titleLarge" style={styles.sectionTitle}>Payment QR</Text>
                <Text style={styles.mutedText}>Manage UPI accounts shown to customers</Text>
              </View>
              <Button compact mode="contained-tonal" icon={showQrForm ? 'close' : 'plus'} onPress={showQrForm ? closeQrForm : () => openQrForm()} style={styles.qrHeaderButton}>
                {showQrForm ? 'Close' : 'Add QR'}
              </Button>
            </View>

            {showQrForm ? (
              <Surface elevation={0} style={styles.qrEditor}>
                <View style={styles.qrEditorPreview}>
                  {qrForm.imageUrl ? (
                    <Image source={{ uri: qrForm.imageUrl }} style={styles.qrEditorImage} />
                  ) : (
                    <View style={styles.qrEditorEmpty}>
                      <MaterialCommunityIcons name="qrcode-plus" size={36} color={colors.textMuted} />
                      <Text style={styles.mutedText}>Upload QR</Text>
                    </View>
                  )}
                </View>
                <TextInput label="QR name" value={qrForm.label} onChangeText={(value) => setQrForm((current) => ({ ...current, label: value }))} mode="outlined" />
                <Button mode="outlined" icon="image-plus" loading={isSaving} disabled={isSaving} onPress={pickQrImage}>Upload QR</Button>
                <TextInput label="QR image URL" value={qrForm.imageUrl} onChangeText={(value) => setQrForm((current) => ({ ...current, imageUrl: value }))} autoCapitalize="none" mode="outlined" />
                <View style={styles.qrSwitchGrid}>
                  <View style={styles.qrSwitchTile}>
                    <View>
                      <Text style={styles.itemName}>Default</Text>
                      <Text style={styles.mutedText}>Shown first</Text>
                    </View>
                    <Switch value={qrForm.isDefault} onValueChange={(value) => setQrForm((current) => ({ ...current, isDefault: value }))} />
                  </View>
                  <View style={styles.qrSwitchTile}>
                    <View>
                      <Text style={styles.itemName}>Active</Text>
                      <Text style={styles.mutedText}>Available for bills</Text>
                    </View>
                    <Switch value={qrForm.isActive} onValueChange={(value) => setQrForm((current) => ({ ...current, isActive: value }))} />
                  </View>
                </View>
                <HelperText type="error" visible={Boolean(error)}>{error}</HelperText>
                <Button mode="contained" icon="content-save-outline" loading={isSaving} disabled={!qrFormValid} onPress={saveQr}>Save QR</Button>
              </Surface>
            ) : null}

            <View style={styles.qrList}>
              {qrs.map((qr) => (
                <Surface key={qr._id} elevation={0} style={styles.qrAccountCard}>
                  <Image source={{ uri: qr.imageUrl }} style={styles.qrAccountImage} />
                  <View style={styles.qrAccountBody}>
                    <View style={styles.qrAccountHead}>
                      <View style={styles.itemText}>
                        <Text style={styles.qrAccountTitle}>{qr.label}</Text>
                        <Text style={styles.mutedText}>{qr.isActive ? 'Ready for UPI bills' : 'Hidden from checkout'}</Text>
                      </View>
                      <MaterialCommunityIcons name={qr.isActive ? 'qrcode-scan' : 'qrcode-remove'} size={24} color={qr.isActive ? colors.primary : colors.textMuted} />
                    </View>
                    <View style={styles.chipRow}>
                      {qr.isDefault ? <Chip compact style={styles.successChip}>Default</Chip> : null}
                      <Chip compact style={qr.isActive ? styles.infoChip : styles.errorChip}>{qr.isActive ? 'Active' : 'Inactive'}</Chip>
                    </View>
                    <View style={styles.qrActions}>
                      <Button compact mode="contained-tonal" icon="pencil" onPress={() => openQrForm(qr)}>Edit</Button>
                      <Button compact mode="text" icon="delete-outline" textColor={colors.danger} onPress={() => confirmDeleteQr(qr)}>Delete</Button>
                    </View>
                  </View>
                </Surface>
              ))}
              {qrs.length === 0 ? (
                <View style={styles.emptyBillBox}>
                  <MaterialCommunityIcons name="qrcode" size={30} color={colors.textMuted} />
                  <Text style={styles.mutedText}>No QR added</Text>
                </View>
              ) : null}
            </View>
          </Surface>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function SummaryRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={strong ? styles.summaryStrong : styles.mutedText}>{label}</Text>
      <Text style={strong ? styles.summaryStrong : styles.itemName}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxl },
  hero: { borderRadius: 28, padding: spacing.lg, gap: spacing.md, backgroundColor: '#111827' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroCopy: { flex: 1, gap: spacing.xs },
  heroEyebrow: { color: '#BFDBFE', fontWeight: '900' },
  heroTitle: { color: colors.surface, fontWeight: '900' },
  heroStats: { flexDirection: 'row', gap: spacing.sm },
  heroStat: { flex: 1, borderRadius: 16, padding: spacing.sm, backgroundColor: 'rgba(255,255,255,0.1)' },
  heroStatValue: { color: colors.surface, fontSize: 18, fontWeight: '900' },
  heroStatLabel: { color: '#CBD5E1', fontSize: 11, fontWeight: '800' },
  title: { color: colors.text, fontWeight: '900' },
  sectionTitle: { color: colors.text, fontWeight: '900' },
  card: { borderRadius: 24, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surface },
  checkoutCard: { borderRadius: 24, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  totalCard: { borderRadius: 26, padding: spacing.lg, gap: spacing.xs, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE' },
  totalLabel: { color: colors.primary, fontWeight: '900' },
  totalValue: { color: colors.text, fontSize: 34, fontWeight: '900' },
  totalCaption: { color: colors.textMuted, fontWeight: '800' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  mutedText: { color: colors.textMuted, lineHeight: 21 },
  controlButton: { height: 48, justifyContent: 'flex-start' },
  emptyBillBox: { minHeight: 90, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flexButton: { flex: 1 },
  discountInput: { width: 120 },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  itemText: { flex: 1, gap: spacing.xs },
  itemName: { color: colors.text, fontWeight: '800' },
  itemTotal: { color: colors.text, fontWeight: '900' },
  methodRow: { flexDirection: 'row', gap: spacing.sm },
  methodButton: { flex: 1 },
  methodButtonContent: { minHeight: 52 },
  qrPayBox: { alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: 18, backgroundColor: '#F8FAFC' },
  qrImage: { width: 220, height: 220, borderRadius: 18, backgroundColor: colors.primarySoft },
  summaryBox: { gap: spacing.sm, paddingTop: spacing.sm },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.md },
  summaryStrong: { color: colors.text, fontSize: 20, fontWeight: '900' },
  submitButton: { height: 50 },
  qrManagerCard: { borderRadius: 24, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surface },
  qrSectionHeader: { gap: spacing.md },
  qrSectionTitle: { gap: spacing.xs },
  qrHeaderButton: { alignSelf: 'flex-start' },
  qrEditor: { borderRadius: 22, padding: spacing.md, gap: spacing.md, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: colors.border },
  qrEditorPreview: { alignItems: 'center' },
  qrEditorImage: { width: 190, height: 190, borderRadius: 22, backgroundColor: colors.primarySoft },
  qrEditorEmpty: { width: '100%', height: 150, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  qrSwitchGrid: { gap: spacing.sm },
  qrSwitchTile: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, padding: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qrList: { gap: spacing.md },
  qrAccountCard: { flexDirection: 'row', gap: spacing.md, padding: spacing.md, borderRadius: 22, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: colors.border },
  qrAccountImage: { width: 92, height: 92, borderRadius: 18, backgroundColor: colors.primarySoft },
  qrAccountBody: { flex: 1, gap: spacing.sm },
  qrAccountHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  qrAccountTitle: { color: colors.text, fontSize: 17, fontWeight: '900' },
  qrActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  qrRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  qrThumb: { width: 56, height: 56, borderRadius: 12, backgroundColor: colors.primarySoft },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  successChip: { backgroundColor: '#DCFCE7' },
  errorChip: { backgroundColor: '#FEE2E2' },
  infoChip: { backgroundColor: colors.primarySoft },
  neutralChip: { backgroundColor: '#EEF2F7' },
});
