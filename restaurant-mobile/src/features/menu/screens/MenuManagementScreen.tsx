import { useCallback, useEffect, useMemo, useState } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Alert, Image, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, HelperText, Menu, Searchbar, Surface, Switch, Text, TextInput } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { useAuth } from '@/features/auth/context/AuthContext';
import { createMenuCategory, createMenuItem, deleteMenuCategory, deleteMenuItem, getMenuCategories, getMenuItems, updateMenuCategoryStatus, updateMenuItem, updateMenuItemAvailability, type MenuCategory, type MenuItem } from '@/features/menu/api/menuApi';
import { uploadImage } from '@/features/uploads/api/uploadsApi';
import { useRealtime } from '@/realtime/RealtimeContext';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

type ItemForm = { name: string; category: string; categoryId?: string; price: string; imageUrl: string; description: string; isAvailable: boolean };

function initialItemForm(): ItemForm {
  return { name: '', category: '', price: '', imageUrl: '', description: '', isAvailable: true };
}

function formFromItem(item: MenuItem): ItemForm {
  return { name: item.name, category: item.category, categoryId: item.categoryId, price: String(item.price), imageUrl: item.imageUrl ?? '', description: item.description ?? '', isAvailable: item.isAvailable };
}

export function MenuManagementScreen() {
  const { employee, token } = useAuth();
  const { lastMenuEventAt } = useRealtime();
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState('');
  const [showItemForm, setShowItemForm] = useState(false);
  const [editingItem, setEditingItem] = useState<MenuItem | null>(null);
  const [categoryMenuVisible, setCategoryMenuVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [itemForm, setItemForm] = useState<ItemForm>(initialItemForm);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const canManage = employee?.role === 'owner' || employee?.role === 'manager';
  const canToggleAvailability = canManage || employee?.role === 'waiter';
  const visibleItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const matchesCategory = selectedCategory ? item.category === selectedCategory : true;
      const matchesSearch = query ? `${item.name} ${item.category} ${item.description ?? ''}`.toLowerCase().includes(query) : true;
      return matchesCategory && matchesSearch;
    });
  }, [items, searchQuery, selectedCategory]);
  const activeCategories = useMemo(() => categories.filter((category) => category.isActive).length, [categories]);
  const availableItems = useMemo(() => items.filter((item) => item.isAvailable).length, [items]);
  const canSaveItem = itemForm.name.trim() && itemForm.category.trim() && Number(itemForm.price) >= 0 && !isSaving;

  const loadMenu = useCallback(async () => {
    if (!token) return;
    setIsRefreshing(true);
    try {
      const [categoryResponse, itemResponse] = await Promise.all([getMenuCategories(token), getMenuItems(token)]);
      setCategories(categoryResponse.data);
      setItems(itemResponse.data);
      setError(null);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load menu');
    } finally {
      setIsRefreshing(false);
    }
  }, [token]);

  useEffect(() => { loadMenu(); }, [loadMenu]);
  useEffect(() => { if (lastMenuEventAt) loadMenu(); }, [lastMenuEventAt, loadMenu]);

  function updateItemForm<TField extends keyof ItemForm>(field: TField, value: ItemForm[TField]) {
    setItemForm((current) => ({ ...current, [field]: value }));
  }

  async function addCategory() {
    if (!token || !categoryName.trim()) return;
    setIsSaving(true);
    try {
      await createMenuCategory(token, { name: categoryName.trim(), isActive: true });
      setCategoryName('');
      setSuccess('Category added');
      await loadMenu();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to add category');
    } finally { setIsSaving(false); }
  }

  function categoryItemCount(category: MenuCategory) {
    return items.filter((item) => item.categoryId === category._id || item.category === category.name).length;
  }

  function confirmDeleteCategory(category: MenuCategory) {
    Alert.alert(
      'Delete category?',
      `${category.name} will be removed if no menu items are using it.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void deleteCategory(category) },
      ],
    );
  }

  async function toggleCategoryStatus(category: MenuCategory) {
    if (!token) return;
    setError(null);
    setSuccess(null);
    setIsSaving(true);
    try {
      await updateMenuCategoryStatus(token, category._id, !category.isActive);
      setSuccess(category.isActive ? 'Category deactivated' : 'Category reactivated');
      await loadMenu();
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Unable to update category');
    } finally { setIsSaving(false); }
  }

  async function deleteCategory(category: MenuCategory) {
    if (!token) return;
    setError(null);
    setSuccess(null);
    setIsSaving(true);
    try {
      await deleteMenuCategory(token, category._id);
      if (selectedCategory === category.name) {
        setSelectedCategory(null);
      }
      setSuccess('Category deleted');
      await loadMenu();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete category');
    } finally { setIsSaving(false); }
  }

  function openCreateItem() { setEditingItem(null); setItemForm(initialItemForm()); setShowItemForm(true); setError(null); setSuccess(null); }
  function openEditItem(item: MenuItem) { setEditingItem(item); setItemForm(formFromItem(item)); setShowItemForm(true); setError(null); setSuccess(null); }
  function closeItemForm() { setShowItemForm(false); setEditingItem(null); setItemForm(initialItemForm()); setCategoryMenuVisible(false); }

  async function pickMenuImage() {
    if (!token) return;
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (permission.status !== 'granted') {
      setError('Photo permission required');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.65,
      base64: true,
    });

    if (result.canceled) return;

    const asset = result.assets[0];
    if (!asset.base64) {
      setError('Unable to upload image');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const response = await uploadImage(token, {
        folder: 'menu',
        dataUri: `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`,
      });
      updateItemForm('imageUrl', response.data.url);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload image');
    } finally { setIsSaving(false); }
  }

  async function saveItem() {
    if (!token || !canSaveItem) return;
    setIsSaving(true); setError(null); setSuccess(null);
    try {
      const payload = { name: itemForm.name.trim(), category: itemForm.category.trim(), categoryId: itemForm.categoryId, price: Number(itemForm.price), imageUrl: itemForm.imageUrl.trim() || undefined, description: itemForm.description.trim() || undefined, isAvailable: itemForm.isAvailable };
      if (editingItem) { await updateMenuItem(token, editingItem._id, payload); setSuccess('Menu item updated'); }
      else { await createMenuItem(token, payload); setSuccess('Menu item added'); }
      closeItemForm(); await loadMenu();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save menu item');
    } finally { setIsSaving(false); }
  }

  function confirmDeleteItem(item: MenuItem) {
    Alert.alert(
      'Delete menu item?',
      `${item.name} will be removed from the captain menu.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => void deleteItem(item) },
      ],
    );
  }

  async function deleteItem(item: MenuItem) {
    if (!token) return;
    setError(null);
    setSuccess(null);
    setIsSaving(true);
    try {
      await deleteMenuItem(token, item._id);
      setSuccess('Menu item deleted');
      if (editingItem?._id === item._id) {
        closeItemForm();
      }
      await loadMenu();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete menu item');
    } finally { setIsSaving(false); }
  }

  async function toggleItemAvailability(item: MenuItem) {
    if (!token) return;
    setError(null);
    setSuccess(null);
    setIsSaving(true);
    try {
      await updateMenuItemAvailability(token, item._id, !item.isAvailable);
      setSuccess(item.isAvailable ? 'Item hidden from captain menu' : 'Item available');
      await loadMenu();
    } catch (availabilityError) {
      setError(availabilityError instanceof Error ? availabilityError.message : 'Unable to update item');
    } finally { setIsSaving(false); }
  }

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={loadMenu} />} keyboardShouldPersistTaps="handled">
        <Surface elevation={0} style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.headerText}>
              <Text style={styles.heroEyebrow}>Menu setup</Text>
              <Text variant="headlineMedium" style={styles.heroTitle}>Catalog</Text>
            </View>
            {canManage ? <Button mode="contained" icon={showItemForm ? 'close' : 'plus'} onPress={showItemForm ? closeItemForm : openCreateItem}>{showItemForm ? 'Close' : 'Add item'}</Button> : null}
          </View>
          <View style={styles.heroStats}>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{items.length}</Text><Text style={styles.heroStatLabel}>Items</Text></View>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{availableItems}</Text><Text style={styles.heroStatLabel}>Available</Text></View>
            <View style={styles.heroStat}><Text style={styles.heroStatValue}>{activeCategories}</Text><Text style={styles.heroStatLabel}>Categories</Text></View>
          </View>
        </Surface>
        {!canManage && canToggleAvailability ? <Chip icon="eye" style={styles.infoChip}>Captain menu availability</Chip> : null}
        {!canManage && !canToggleAvailability ? <Chip icon="eye" style={styles.infoChip}>Read-only menu view</Chip> : null}
        {success ? <Chip icon="check-circle" style={styles.successChip}>{success}</Chip> : null}
        {error ? <Chip icon="alert-circle" style={styles.errorChip}>{error}</Chip> : null}
        {canManage ? (
          <Surface elevation={1} style={styles.card}>
            <View style={styles.sectionHeader}>
              <View>
                <Text variant="titleLarge" style={styles.sectionTitle}>Categories</Text>
                <Text style={styles.mutedText}>Used by captain ordering filters</Text>
              </View>
            </View>
            <View style={styles.categoryCreateRow}>
              <TextInput style={styles.rowInput} label="New category" value={categoryName} onChangeText={setCategoryName} mode="outlined" dense />
              <Button mode="contained-tonal" onPress={addCategory} disabled={!categoryName.trim() || isSaving}>Add</Button>
            </View>
            {categories.length > 0 ? (
              <View style={styles.categoryList}>
                {categories.map((category) => {
                  const itemCount = categoryItemCount(category);

                  return (
                    <Surface key={category._id} elevation={0} style={styles.categoryTile}>
                      <View style={styles.categoryIcon}>
                        <MaterialCommunityIcons name="shape-outline" color={category.isActive ? colors.primary : colors.textMuted} size={22} />
                      </View>
                      <View style={styles.categoryText}>
                        <Text style={styles.categoryName}>{category.name}</Text>
                        <Text style={styles.mutedText}>{itemCount} items</Text>
                      </View>
                      <Chip compact style={category.isActive ? styles.successChip : styles.neutralChip}>{category.isActive ? 'Active' : 'Hidden'}</Chip>
                      <Button compact mode="text" onPress={() => toggleCategoryStatus(category)}>{category.isActive ? 'Hide' : 'Show'}</Button>
                      <Button compact mode="text" icon="delete-outline" textColor={colors.danger} disabled={itemCount > 0} onPress={() => confirmDeleteCategory(category)}>Delete</Button>
                    </Surface>
                  );
                })}
              </View>
            ) : null}
          </Surface>
        ) : null}
        {showItemForm ? (
          <Surface elevation={2} style={styles.editorCard}>
            <View style={styles.sectionHeader}>
              <View>
                <Text variant="titleLarge" style={styles.sectionTitle}>{editingItem ? 'Edit item' : 'Add item'}</Text>
                <Text style={styles.mutedText}>Images make captain ordering faster</Text>
              </View>
            </View>
            {itemForm.imageUrl ? <Image source={{ uri: itemForm.imageUrl }} style={styles.formImagePreview} /> : <View style={styles.formImageEmpty}><MaterialCommunityIcons name="image-plus" size={36} color={colors.textMuted} /><Text style={styles.mutedText}>No image selected</Text></View>}
            <Button mode="outlined" icon="image-plus" loading={isSaving} disabled={isSaving} onPress={pickMenuImage}>Upload image</Button>
            <TextInput label="Item name" value={itemForm.name} onChangeText={(value) => updateItemForm('name', value)} mode="outlined" />
            <Menu visible={categoryMenuVisible} onDismiss={() => setCategoryMenuVisible(false)} anchor={<Button mode="outlined" icon="shape-outline" contentStyle={styles.controlButton} onPress={() => setCategoryMenuVisible(true)}>{itemForm.category || 'Select category'}</Button>}>
              {categories.map((category) => <Menu.Item key={category._id} title={category.name} onPress={() => { updateItemForm('category', category.name); updateItemForm('categoryId', category._id); setCategoryMenuVisible(false); }} />)}
            </Menu>
            <TextInput label="Price" value={itemForm.price} onChangeText={(value) => updateItemForm('price', value)} keyboardType="decimal-pad" mode="outlined" />
            <TextInput label="Image URL" value={itemForm.imageUrl} onChangeText={(value) => updateItemForm('imageUrl', value)} autoCapitalize="none" mode="outlined" />
            <TextInput label="Description" value={itemForm.description} onChangeText={(value) => updateItemForm('description', value)} mode="outlined" multiline />
            <View style={styles.switchRow}><Text style={styles.sectionTitle}>Available</Text><Switch value={itemForm.isAvailable} onValueChange={(value) => updateItemForm('isAvailable', value)} /></View>
            <HelperText type="error" visible={Boolean(error)}>{error}</HelperText>
            <Button mode="contained" loading={isSaving} disabled={!canSaveItem} onPress={saveItem} contentStyle={styles.submitButton}>{editingItem ? 'Save changes' : 'Create item'}</Button>
          </Surface>
        ) : null}
        <Searchbar placeholder="Search menu items" value={searchQuery} onChangeText={setSearchQuery} style={styles.searchBar} inputStyle={styles.searchInput} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          <Chip selected={!selectedCategory} onPress={() => setSelectedCategory(null)} style={styles.filterChip}>All {items.length}</Chip>
          {categories.map((category) => <Chip key={category._id} selected={selectedCategory === category.name} onPress={() => setSelectedCategory(category.name)} style={styles.filterChip}>{category.name} {categoryItemCount(category)}</Chip>)}
        </ScrollView>
        <View style={styles.grid}>
          {visibleItems.map((item) => (
            <Surface key={item._id} elevation={1} style={styles.itemCard}>
              <View style={styles.itemBody}>
                <View style={styles.itemTopRow}>
                  <Chip compact style={styles.neutralChip}>{item.category}</Chip>
                  <Chip compact style={item.isAvailable ? styles.successChip : styles.errorChip}>{item.isAvailable ? 'Available' : 'Hidden'}</Chip>
                </View>
                <Text variant="titleMedium" style={styles.itemName}>{item.name}</Text>
                {item.description ? <Text numberOfLines={2} style={styles.mutedText}>{item.description}</Text> : null}
                <Text style={styles.priceText}>Rs {item.price}</Text>
                {canToggleAvailability ? (
                  <View style={styles.itemActions}>
                    {canManage ? <Button compact mode="contained-tonal" icon="pencil" onPress={() => openEditItem(item)}>Edit</Button> : null}
                    <Button compact mode="text" onPress={() => toggleItemAvailability(item)}>{item.isAvailable ? 'Hide' : 'Show'}</Button>
                    {canManage ? <Button compact mode="text" icon="delete-outline" textColor={colors.danger} onPress={() => confirmDeleteItem(item)}>Delete</Button> : null}
                  </View>
                ) : null}
              </View>
              <View style={styles.itemImageWrap}>
                {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={styles.itemImage} /> : <View style={styles.imagePlaceholder}><Text style={styles.placeholderText}>No image</Text></View>}
              </View>
            </Surface>
          ))}
          {visibleItems.length === 0 ? <Surface elevation={1} style={styles.emptyCard}><Text style={styles.sectionTitle}>No menu items</Text><Text style={styles.mutedText}>Try another category or search term.</Text></Surface> : null}
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg },
  hero: { borderRadius: 28, padding: spacing.lg, gap: spacing.md, backgroundColor: '#111827' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  heroEyebrow: { color: '#BFDBFE', fontWeight: '900' },
  heroTitle: { color: colors.surface, fontWeight: '900' },
  heroStats: { flexDirection: 'row', gap: spacing.sm },
  heroStat: { flex: 1, borderRadius: 16, padding: spacing.sm, backgroundColor: 'rgba(255,255,255,0.1)' },
  heroStatValue: { color: colors.surface, fontSize: 22, fontWeight: '900' },
  heroStatLabel: { color: '#CBD5E1', fontSize: 11, fontWeight: '800' },
  headerText: { flex: 1, gap: spacing.xs },
  title: { color: colors.text, fontWeight: '800' },
  sectionTitle: { color: colors.text, fontWeight: '800' },
  mutedText: { color: colors.textMuted, lineHeight: 21 },
  card: { borderRadius: 22, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surface },
  editorCard: { borderRadius: 24, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.primary },
  sectionHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  categoryCreateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  rowInput: { flex: 1 },
  categoryList: { gap: spacing.sm },
  categoryTile: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderRadius: 16, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: colors.border },
  categoryIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface },
  categoryText: { flex: 1 },
  categoryName: { color: colors.text, fontWeight: '900' },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  controlButton: { height: 48, justifyContent: 'flex-start' },
  submitButton: { height: 50 },
  searchBar: { borderRadius: 16, backgroundColor: colors.surface },
  searchInput: { minHeight: 0 },
  filterRow: { gap: spacing.sm, paddingRight: spacing.lg },
  filterChip: { backgroundColor: colors.surface },
  grid: { gap: spacing.md },
  itemCard: { flexDirection: 'row', borderRadius: 24, padding: spacing.md, gap: spacing.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  itemImageWrap: { width: 118 },
  itemImage: { width: 118, height: 118, borderRadius: 20, backgroundColor: colors.primarySoft },
  formImagePreview: { width: '100%', height: 190, borderRadius: 20, backgroundColor: colors.primarySoft },
  formImageEmpty: { height: 160, borderRadius: 20, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: colors.border },
  imagePlaceholder: { width: 118, height: 118, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  placeholderText: { color: colors.textMuted, fontWeight: '700' },
  itemBody: { flex: 1, gap: spacing.sm },
  itemTopRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs },
  itemActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  itemName: { color: colors.text, fontWeight: '900' },
  priceText: { color: colors.text, fontSize: 18, fontWeight: '900' },
  infoChip: { backgroundColor: colors.primarySoft },
  successChip: { backgroundColor: '#DCFCE7' },
  errorChip: { backgroundColor: '#FEE2E2' },
  neutralChip: { backgroundColor: '#EEF2F7' },
  emptyCard: { borderRadius: 20, padding: spacing.lg, gap: spacing.sm, backgroundColor: colors.surface },
});
