import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Avatar, Button, Chip, HelperText, IconButton, Menu, Surface, Switch, Text, TextInput } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { useAuth } from '@/features/auth/context/AuthContext';
import { createEmployee, getEmployees, resetEmployeePassword, updateEmployee } from '@/features/employees/api/employeesApi';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';
import type { Employee, EmployeeRole } from '@/types/auth';

const assignableRoles: EmployeeRole[] = ['manager', 'cashier', 'waiter', 'kitchen', 'inventory'];

const roleLabels: Record<EmployeeRole, string> = {
  owner: 'Owner',
  manager: 'Manager',
  cashier: 'Cashier',
  waiter: 'Captain',
  kitchen: 'Kitchen',
  inventory: 'Inventory',
};

type EmployeeFormState = {
  name: string;
  email: string;
  phone: string;
  role: EmployeeRole;
  password: string;
  isActive: boolean;
};

type FormMode = 'create' | 'edit' | 'reset-password';

function canManageEmployees(role?: EmployeeRole) {
  return role === 'owner' || role === 'manager';
}

function initialFormState(): EmployeeFormState {
  return {
    name: '',
    email: '',
    phone: '',
    role: 'waiter',
    password: '',
    isActive: true,
  };
}

function formStateFromEmployee(employee: Employee): EmployeeFormState {
  return {
    name: employee.name,
    email: employee.email ?? '',
    phone: employee.phone ?? '',
    role: employee.role,
    password: '',
    isActive: employee.isActive,
  };
}

function initials(name: string) {
  return name
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

function contactLabel(item: Employee) {
  return item.email ?? item.phone ?? 'No contact';
}

export function EmployeesScreen() {
  const { employee, token } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [formMode, setFormMode] = useState<FormMode | null>(null);
  const [selectedEmployee, setSelectedEmployee] = useState<Employee | null>(null);
  const [roleMenuVisible, setRoleMenuVisible] = useState(false);
  const [form, setForm] = useState<EmployeeFormState>(initialFormState);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const isAllowed = canManageEmployees(employee?.role);
  const showForm = formMode !== null;

  const canSave = useMemo(() => {
    if (formMode === 'reset-password') {
      return Boolean(selectedEmployee) && form.password.length >= 6;
    }

    return form.name.trim().length > 0 && (form.email.trim().length > 0 || form.phone.trim().length > 0) && (
      formMode === 'edit' || form.password.length >= 6
    );
  }, [form.email, form.name, form.password.length, form.phone, formMode, selectedEmployee]);

  const loadEmployees = useCallback(async () => {
    if (!token || !isAllowed) {
      return;
    }

    setIsRefreshing(true);
    try {
      const response = await getEmployees(token);
      setEmployees(response.data);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load employees');
    } finally {
      setIsRefreshing(false);
    }
  }, [isAllowed, token]);

  useEffect(() => {
    loadEmployees();
  }, [loadEmployees]);

  function updateForm<TField extends keyof EmployeeFormState>(field: TField, value: EmployeeFormState[TField]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function openCreateForm() {
    setError(null);
    setSuccess(null);
    setSelectedEmployee(null);
    setForm(initialFormState());
    setFormMode('create');
  }

  function openEditForm(item: Employee) {
    setError(null);
    setSuccess(null);
    setSelectedEmployee(item);
    setForm(formStateFromEmployee(item));
    setFormMode('edit');
  }

  function openResetPasswordForm(item: Employee) {
    setError(null);
    setSuccess(null);
    setSelectedEmployee(item);
    setForm({ ...formStateFromEmployee(item), password: '' });
    setFormMode('reset-password');
  }

  function closeForm() {
    setFormMode(null);
    setSelectedEmployee(null);
    setForm(initialFormState());
    setRoleMenuVisible(false);
    setError(null);
  }

  async function handleSave() {
    if (!token || !canSave || isSaving || !formMode) {
      return;
    }

    setError(null);
    setSuccess(null);
    setIsSaving(true);

    try {
      if (formMode === 'create') {
        await createEmployee(token, {
          name: form.name.trim(),
          email: form.email.trim() || undefined,
          phone: form.phone.trim() || undefined,
          role: form.role,
          password: form.password,
          isActive: form.isActive,
        });
        setSuccess('Employee created successfully');
      } else if (formMode === 'edit' && selectedEmployee) {
        await updateEmployee(token, selectedEmployee.id, {
          name: form.name.trim(),
          email: form.email.trim() || undefined,
          phone: form.phone.trim() || undefined,
          role: form.role,
          isActive: form.isActive,
        });
        setSuccess('Employee updated successfully');
      } else if (formMode === 'reset-password' && selectedEmployee) {
        await resetEmployeePassword(token, selectedEmployee.id, form.password);
        setSuccess(`Password reset for ${selectedEmployee.name}`);
      }

      closeForm();
      await loadEmployees();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save employee');
    } finally {
      setIsSaving(false);
    }
  }

  function confirmToggleEmployeeStatus(item: Employee) {
    const nextActive = !item.isActive;

    if (nextActive) {
      void toggleEmployeeStatus(item, true);
      return;
    }

    Alert.alert(
      'Deactivate employee?',
      `${item.name} will not be able to log in until reactivated.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Deactivate', style: 'destructive', onPress: () => void toggleEmployeeStatus(item, false) },
      ],
    );
  }

  async function toggleEmployeeStatus(item: Employee, isActive: boolean) {
    if (!token || item.id === employee?.id) {
      setError(item.id === employee?.id ? 'You cannot deactivate your own account' : 'Unable to update employee');
      return;
    }

    setError(null);
    setSuccess(null);
    setIsSaving(true);

    try {
      await updateEmployee(token, item.id, {
        name: item.name,
        email: item.email,
        phone: item.phone,
        role: item.role,
        isActive,
      });
      setSuccess(isActive ? 'Employee reactivated' : 'Employee deactivated');
      await loadEmployees();
    } catch (statusError) {
      setError(statusError instanceof Error ? statusError.message : 'Unable to update employee status');
    } finally {
      setIsSaving(false);
    }
  }

  const formTitle = formMode === 'edit' ? 'Edit employee' : formMode === 'reset-password' ? 'Reset password' : 'Add employee';
  const saveLabel = formMode === 'edit' ? 'Save changes' : formMode === 'reset-password' ? 'Update password' : 'Create employee';

  if (!isAllowed) {
    return (
      <Screen>
        <Surface elevation={1} style={styles.emptyPanel}>
          <Text variant="headlineSmall" style={styles.title}>Staff access</Text>
        </Surface>
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={isRefreshing} onRefresh={loadEmployees} />}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text variant="headlineMedium" style={styles.title}>Staff</Text>
          </View>
          <Button mode="contained" icon={showForm ? 'close' : 'account-plus'} onPress={showForm ? closeForm : openCreateForm}>
            {showForm ? 'Cancel' : 'Add'}
          </Button>
        </View>

        {showForm ? (
          <Surface elevation={2} style={styles.formCard}>
            {formMode === 'reset-password' ? (
              <View style={styles.formHeader}>
                <Avatar.Text size={42} label={initials(selectedEmployee?.name ?? 'ST')} />
                <View style={styles.formHeaderText}>
                  <Text variant="titleLarge" style={styles.sectionTitle}>{formTitle}</Text>
                  <Text style={styles.mutedText}>{selectedEmployee?.name}</Text>
                </View>
              </View>
            ) : (
              <Text variant="titleLarge" style={styles.sectionTitle}>{formTitle}</Text>
            )}

            {formMode !== 'reset-password' ? (
              <>
                <TextInput label="Full name" value={form.name} onChangeText={(value) => updateForm('name', value)} mode="outlined" />
                <TextInput
                  label="Email"
                  value={form.email}
                  onChangeText={(value) => updateForm('email', value)}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  mode="outlined"
                />
                <TextInput label="Phone" value={form.phone} onChangeText={(value) => updateForm('phone', value)} keyboardType="phone-pad" mode="outlined" />
                <Menu
                  visible={roleMenuVisible}
                  onDismiss={() => setRoleMenuVisible(false)}
                  anchor={
                    <Button mode="outlined" icon="account-cog" contentStyle={styles.roleButton} onPress={() => setRoleMenuVisible(true)}>
                      Role: {roleLabels[form.role]}
                    </Button>
                  }
                >
                  {assignableRoles.map((role) => (
                    <Menu.Item
                      key={role}
                      title={roleLabels[role]}
                      onPress={() => {
                        updateForm('role', role);
                        setRoleMenuVisible(false);
                      }}
                    />
                  ))}
                </Menu>
                {formMode === 'create' ? (
                  <TextInput
                    label="Temporary password"
                    value={form.password}
                    onChangeText={(value) => updateForm('password', value)}
                    secureTextEntry
                    mode="outlined"
                  />
                ) : null}
                <View style={styles.switchRow}>
                  <View style={styles.switchText}>
                    <Text variant="titleSmall" style={styles.label}>Active account</Text>
                  </View>
                  <Switch value={form.isActive} onValueChange={(value) => updateForm('isActive', value)} />
                </View>
              </>
            ) : (
              <TextInput
                label="New temporary password"
                value={form.password}
                onChangeText={(value) => updateForm('password', value)}
                secureTextEntry
                mode="outlined"
              />
            )}

            <HelperText type="error" visible={Boolean(error)}>{error}</HelperText>
            <Button mode="contained" loading={isSaving} disabled={!canSave || isSaving} onPress={handleSave} contentStyle={styles.submitButton}>
              {saveLabel}
            </Button>
          </Surface>
        ) : null}

        {success ? <Chip icon="check-circle" style={styles.successChip}>{success}</Chip> : null}
        {!showForm && error ? <Chip icon="alert-circle" style={styles.errorChip}>{error}</Chip> : null}

        <View style={styles.summaryRow}>
          <Surface elevation={1} style={styles.summaryTile}>
            <Text style={styles.summaryValue}>{employees.length}</Text>
            <Text style={styles.summaryLabel}>Staff</Text>
          </Surface>
          <Surface elevation={1} style={styles.summaryTile}>
            <Text style={styles.summaryValue}>{employees.filter((item) => item.isActive).length}</Text>
            <Text style={styles.summaryLabel}>Active</Text>
          </Surface>
          <Surface elevation={1} style={styles.summaryTile}>
            <Text style={styles.summaryValue}>{employees.filter((item) => !item.isActive).length}</Text>
            <Text style={styles.summaryLabel}>Inactive</Text>
          </Surface>
        </View>

        <View style={styles.staffGrid}>
          {employees.length === 0 ? (
            <Surface elevation={1} style={styles.emptyPanel}>
              <Text style={styles.sectionTitle}>No staff</Text>
            </Surface>
          ) : (
            employees.map((item) => (
              <Surface key={item.id} elevation={1} style={[styles.staffCard, !item.isActive && styles.inactiveCard]}>
                <View style={styles.staffTop}>
                  <Avatar.Text size={48} label={initials(item.name)} />
                  <View style={styles.staffText}>
                    <Text variant="titleMedium" numberOfLines={1} style={styles.staffName}>{item.name}</Text>
                    <Text numberOfLines={1} style={styles.mutedText}>{contactLabel(item)}</Text>
                  </View>
                </View>

                <View style={styles.chipRow}>
                  <Chip compact style={styles.roleChip}>{roleLabels[item.role]}</Chip>
                  <Chip compact style={item.isActive ? styles.activeChip : styles.inactiveChip}>
                    {item.isActive ? 'Active' : 'Inactive'}
                  </Chip>
                </View>

                <View style={styles.iconActions}>
                  <IconButton icon="pencil" mode="contained-tonal" size={20} onPress={() => openEditForm(item)} />
                  <IconButton icon="lock-reset" mode="contained-tonal" size={20} onPress={() => openResetPasswordForm(item)} />
                  {item.id !== employee?.id ? (
                    <IconButton
                      icon={item.isActive ? 'account-off-outline' : 'account-check-outline'}
                      mode="contained-tonal"
                      iconColor={item.isActive ? colors.danger : colors.success}
                      size={20}
                      disabled={isSaving}
                      onPress={() => confirmToggleEmployeeStatus(item)}
                    />
                  ) : null}
                </View>
              </Surface>
            ))
          )}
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
  label: {
    color: colors.text,
  },
  formCard: {
    borderRadius: 22,
    padding: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  formHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  formHeaderText: {
    flex: 1,
  },
  roleButton: {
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
  submitButton: {
    height: 50,
  },
  successChip: {
    backgroundColor: '#DCFCE7',
  },
  errorChip: {
    backgroundColor: '#FEE2E2',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  summaryTile: {
    flex: 1,
    borderRadius: 18,
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  summaryValue: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '900',
  },
  summaryLabel: {
    color: colors.textMuted,
    fontWeight: '800',
  },
  staffGrid: {
    gap: spacing.md,
  },
  staffCard: {
    borderRadius: 22,
    padding: spacing.md,
    gap: spacing.md,
    backgroundColor: colors.surface,
  },
  staffTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  staffText: {
    flex: 1,
  },
  staffName: {
    color: colors.text,
    fontWeight: '900',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  roleChip: {
    backgroundColor: colors.primarySoft,
  },
  activeChip: {
    backgroundColor: '#DCFCE7',
  },
  inactiveChip: {
    backgroundColor: '#FEE2E2',
  },
  iconActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  inactiveCard: {
    opacity: 0.68,
  },
  emptyPanel: {
    borderRadius: 22,
    padding: spacing.lg,
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
});
