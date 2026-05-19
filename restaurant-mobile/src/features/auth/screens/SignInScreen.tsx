import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, Surface, Text, TextInput } from 'react-native-paper';

import { Screen } from '@/components/common/Screen';
import { useAuth } from '@/features/auth/context/AuthContext';
import { colors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

export function SignInScreen() {
  const { login, isSubmitting } = useAuth();
  const [identifier, setIdentifier] = useState('owner@restaurant.local');
  const [password, setPassword] = useState('Owner@12345');
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = identifier.trim().length > 0 && password.length > 0 && !isSubmitting;

  async function handleLogin() {
    if (!canSubmit) {
      return;
    }

    setError(null);

    try {
      await login(identifier.trim(), password);
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : 'Unable to sign in');
    }
  }

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardView}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <Surface elevation={0} style={styles.heroCard}>
            <View style={styles.brandRow}>
              <View style={styles.logoMark}>
                <Text style={styles.logoText}>RM</Text>
              </View>
              <View style={styles.brandText}>
                <Text style={styles.brandLabel}>Restaurant Manager</Text>
                <Text variant="headlineMedium" style={styles.title}>
                  Sign in
                </Text>
              </View>
            </View>

            <TextInput
              label="Email or phone"
              value={identifier}
              onChangeText={setIdentifier}
              autoCapitalize="none"
              keyboardType="email-address"
              mode="outlined"
              left={<TextInput.Icon icon="account-outline" />}
            />
            <TextInput
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!isPasswordVisible}
              mode="outlined"
              left={<TextInput.Icon icon="lock-outline" />}
              right={
                <TextInput.Icon
                  icon={isPasswordVisible ? 'eye-off-outline' : 'eye-outline'}
                  onPress={() => setIsPasswordVisible((value) => !value)}
                />
              }
            />
            <HelperText type="error" visible={Boolean(error)}>
              {error}
            </HelperText>
            <Button mode="contained" onPress={handleLogin} loading={isSubmitting} disabled={!canSubmit} contentStyle={styles.buttonContent}>
              Sign in
            </Button>
          </Surface>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  heroCard: {
    borderRadius: 28,
    padding: spacing.lg,
    gap: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  logoMark: {
    width: 58,
    height: 58,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
  },
  logoText: {
    color: colors.surface,
    fontSize: 20,
    fontWeight: '900',
  },
  brandText: {
    flex: 1,
    gap: spacing.xs,
  },
  brandLabel: {
    color: colors.textMuted,
    fontWeight: '700',
  },
  title: {
    color: colors.text,
    fontWeight: '900',
  },
  buttonContent: {
    height: 50,
  },
});
