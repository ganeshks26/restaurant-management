import { useCallback, useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, HelperText, Surface, Text, TextInput } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { useAuth } from '@/features/auth/context/AuthContext';
import { getRestaurantSettings, updateRestaurantSettings, type RestaurantSettings } from '@/features/restaurant/api/restaurantApi';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

function canEditRestaurant(role?: string) {
  return role === 'owner' || role === 'manager';
}

export function RestaurantSettingsScreen() {
  const { employee, token } = useAuth();
  const [settings, setSettings] = useState<RestaurantSettings | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const editable = canEditRestaurant(employee?.role);
  const canSave = useMemo(() => name.trim().length > 0 && !isSaving, [isSaving, name]);

  const syncForm = useCallback((value: RestaurantSettings | null) => {
    setName(value?.name ?? '');
    setPhone(value?.phone ?? '');
    setAddress(value?.address ?? '');
  }, []);

  const loadSettings = useCallback(async () => {
    if (!token) {
      return;
    }

    setIsRefreshing(true);
    try {
      const response = await getRestaurantSettings(token);
      setSettings(response.data);
      syncForm(response.data);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load restaurant settings');
    } finally {
      setIsRefreshing(false);
    }
  }, [syncForm, token]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  function cancelEditing() {
    syncForm(settings);
    setIsEditing(false);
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
      const response = await updateRestaurantSettings(token, {
        name: name.trim(),
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
      });
      setSettings(response.data);
      syncForm(response.data);
      setIsEditing(false);
      setSuccess('Restaurant settings saved');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save restaurant settings');
    } finally {
      setIsSaving(false);
    }
  }

  const hasSettings = Boolean(settings);
  const fieldsDisabled = !editable || !isEditing;

  return (
    <Screen padded={false}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={loadSettings} />}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text variant="headlineMedium" style={styles.title}>Restaurant Settings</Text>
          </View>
          {editable ? (
            <Button mode={isEditing ? 'outlined' : 'contained'} icon={isEditing ? 'close' : 'pencil'} onPress={isEditing ? cancelEditing : () => setIsEditing(true)}>
              {isEditing ? 'Cancel' : hasSettings ? 'Edit' : 'Create'}
            </Button>
          ) : null}
        </View>

        {!editable ? <Chip icon="lock" style={styles.infoChip}>Locked</Chip> : null}
        {success ? <Chip icon="check-circle" style={styles.successChip}>{success}</Chip> : null}

        <Surface elevation={2} style={styles.formCard}>
          <TextInput label="Restaurant name" value={name} onChangeText={setName} disabled={fieldsDisabled} mode="outlined" />
          <TextInput label="Phone" value={phone} onChangeText={setPhone} disabled={fieldsDisabled} keyboardType="phone-pad" mode="outlined" />
          <TextInput
            label="Address"
            value={address}
            onChangeText={setAddress}
            disabled={fieldsDisabled}
            mode="outlined"
            multiline
            numberOfLines={4}
          />
          <HelperText type="error" visible={Boolean(error)}>{error}</HelperText>
          {editable && isEditing ? (
            <Button mode="contained" loading={isSaving} disabled={!canSave} onPress={handleSave} contentStyle={styles.submitButton}>
              Save settings
            </Button>
          ) : null}
        </Surface>

      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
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
  formCard: {
    borderRadius: 22,
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  submitButton: {
    height: 50,
  },
  infoChip: {
    backgroundColor: colors.primarySoft,
  },
  successChip: {
    backgroundColor: '#DCFCE7',
  },
  futureCard: {
    borderRadius: 22,
    padding: spacing.lg,
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
});
