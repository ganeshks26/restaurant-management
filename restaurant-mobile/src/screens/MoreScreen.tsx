import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Surface, Text } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { useAuth } from '@/features/auth/context/AuthContext';
import type { MoreStackParamList } from '@/navigation/routes';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

type MoreDestination = Exclude<keyof MoreStackParamList, 'MoreHome'>;
type MaterialIconName = React.ComponentProps<typeof MaterialCommunityIcons>['name'];

const destinations: Array<{ name: MoreDestination; label: string; icon: MaterialIconName }> = [
  { name: 'Tables', label: 'Table Setup', icon: 'table-chair' },
  { name: 'Menu', label: 'Menu Setup', icon: 'silverware-fork-knife' },
  { name: 'Staff', label: 'Staff', icon: 'account-group-outline' },
  { name: 'Inventory', label: 'Inventory', icon: 'package-variant-closed' },
  { name: 'Settings', label: 'Settings', icon: 'cog-outline' },
  { name: 'Profile', label: 'Profile', icon: 'account-circle-outline' },
];

export function MoreScreen() {
  const navigation = useNavigation<any>();
  const { employee } = useAuth();
  const canManageStaff = employee?.role === 'owner' || employee?.role === 'manager';
  const visibleDestinations = destinations.filter((destination) => canManageStaff || destination.name !== 'Staff');

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text variant="headlineMedium" style={styles.title}>More</Text>
        </View>
        <View style={styles.list}>
          {visibleDestinations.map((destination) => (
            <Pressable
              key={destination.name}
              accessibilityRole="button"
              onPress={() => navigation.navigate(destination.name)}
              style={({ pressed }) => pressed && styles.pressed}
            >
              <Surface elevation={1} style={styles.row}>
                <View style={styles.iconBox}>
                  <MaterialCommunityIcons name={destination.icon} color={colors.primary} size={28} />
                </View>
                <View style={styles.rowText}>
                  <Text variant="titleMedium" style={styles.rowTitle}>{destination.label}</Text>
                </View>
                <MaterialCommunityIcons name="chevron-right" color={colors.textMuted} size={26} />
              </Surface>
            </Pressable>
          ))}
        </View>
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
    gap: spacing.xs,
  },
  title: {
    color: colors.text,
    fontWeight: '800',
  },
  mutedText: {
    color: colors.textMuted,
    lineHeight: 21,
  },
  list: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    padding: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  rowText: {
    flex: 1,
    gap: spacing.xs,
  },
  rowTitle: {
    color: colors.text,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.72,
  },
});
