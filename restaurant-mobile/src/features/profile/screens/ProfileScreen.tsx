import { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Avatar, Button, Chip, Surface, Text, TextInput } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { useAuth } from '@/features/auth/context/AuthContext';
import { uploadImage } from '@/features/uploads/api/uploadsApi';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

const roleLabels = {
  owner: 'Owner',
  manager: 'Manager',
  cashier: 'Cashier',
  waiter: 'Captain',
  kitchen: 'Kitchen',
  inventory: 'Inventory',
} as const;

function initials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function ProfileScreen() {
  const { employee, logout, token, updateProfile } = useAuth();
  const [displayName, setDisplayName] = useState(employee?.displayName ?? '');
  const [profileImageUrl, setProfileImageUrl] = useState(employee?.profileImageUrl);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    setDisplayName(employee?.displayName ?? '');
    setProfileImageUrl(employee?.profileImageUrl);
  }, [employee?.displayName, employee?.profileImageUrl]);

  async function pickProfileImage() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (permission.status !== 'granted') {
      setError('Photo library permission is required to update your profile photo');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.55,
      base64: true,
    });

    if (result.canceled) {
      return;
    }

    const asset = result.assets[0];
    if (!asset.base64 || !token) {
      setError('Unable to upload photo');
      return;
    }

    setIsSaving(true);
    setError(null);
    try {
      const response = await uploadImage(token, {
        folder: 'profiles',
        dataUri: `data:${asset.mimeType ?? 'image/jpeg'};base64,${asset.base64}`,
      });
      setProfileImageUrl(response.data.url);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Unable to upload photo');
    } finally {
      setIsSaving(false);
    }
  }

  function removeProfileImage() {
    setProfileImageUrl('');
    setSuccess(null);
    setError(null);
  }

  async function handleSave() {
    setError(null);
    setSuccess(null);
    setIsSaving(true);

    try {
      await updateProfile({
        displayName: displayName.trim() || undefined,
        profileImageUrl,
      });
      setSuccess('Profile updated');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to update profile');
    } finally {
      setIsSaving(false);
    }
  }

  if (!employee) {
    return null;
  }

  const visibleName = employee.displayName || employee.name;

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Surface elevation={2} style={styles.profileCard}>
          <View style={styles.avatarWrap}>
            {profileImageUrl ? (
              <Image source={{ uri: profileImageUrl }} style={styles.avatarImage} />
            ) : (
              <Avatar.Text size={92} label={initials(visibleName)} />
            )}
            <Button mode="text" icon="camera" onPress={pickProfileImage}>
              Change photo
            </Button>
            {profileImageUrl ? (
              <Button mode="text" icon="delete-outline" textColor={colors.danger} onPress={removeProfileImage}>
                Remove photo
              </Button>
            ) : null}
          </View>

          <Text variant="headlineSmall" style={styles.title}>{visibleName}</Text>
          <Chip>{roleLabels[employee.role]}</Chip>
        </Surface>

        <Surface elevation={1} style={styles.sectionCard}>
          <Text variant="titleLarge" style={styles.sectionTitle}>Editable profile</Text>
          <TextInput
            label="Display name"
            value={displayName}
            onChangeText={setDisplayName}
            mode="outlined"
            placeholder={employee.name}
          />
          {error ? <Chip icon="alert-circle" style={styles.errorChip}>{error}</Chip> : null}
          {success ? <Chip icon="check-circle" style={styles.successChip}>{success}</Chip> : null}
          <Button mode="contained" loading={isSaving} disabled={isSaving} onPress={handleSave} contentStyle={styles.submitButton}>
            Save profile
          </Button>
        </Surface>

        <Surface elevation={1} style={styles.sectionCard}>
          <Text variant="titleLarge" style={styles.sectionTitle}>Official details</Text>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Full name</Text>
            <Text style={styles.detailValue}>{employee.name}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Email</Text>
            <Text style={styles.detailValue}>{employee.email ?? 'Not set'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Phone</Text>
            <Text style={styles.detailValue}>{employee.phone ?? 'Not set'}</Text>
          </View>
          <View style={styles.detailRow}>
            <Text style={styles.detailLabel}>Status</Text>
            <Text style={[styles.detailValue, employee.isActive ? styles.activeText : styles.inactiveText]}>
              {employee.isActive ? 'Active' : 'Inactive'}
            </Text>
          </View>
        </Surface>

        <Button mode="outlined" icon="logout" onPress={logout} contentStyle={styles.submitButton}>
          Logout
        </Button>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: spacing.lg,
    gap: spacing.lg,
  },
  profileCard: {
    alignItems: 'center',
    borderRadius: 24,
    padding: spacing.xl,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  avatarWrap: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  avatarImage: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: colors.primarySoft,
  },
  title: {
    color: colors.text,
    fontWeight: '800',
  },
  sectionCard: {
    borderRadius: 22,
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  sectionTitle: {
    color: colors.text,
    fontWeight: '800',
  },
  successChip: {
    backgroundColor: '#DCFCE7',
  },
  errorChip: {
    backgroundColor: '#FEE2E2',
  },
  submitButton: {
    height: 50,
  },
  detailRow: {
    gap: spacing.xs,
  },
  detailLabel: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  detailValue: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '600',
  },
  activeText: {
    color: colors.success,
  },
  inactiveText: {
    color: colors.danger,
  },
});
