import { strings } from '@/i18n';
import { ArrowLeft } from '@/lib/icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordStrengthMeter } from '@/components/ui/password-strength-meter';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { signOutOtherDevices } from '@/services/auth';
import { apiErrorMessage } from '@/utils/api-errors';
import { isInvalidCredentials, signInErrorMessage } from '@/utils/auth-errors';
import { passwordResetErrorMessage } from '@/utils/password-reset';
import { validateLoginPassword, validateNewPassword } from '@/utils/validation';
import { goBackOr } from '@/utils/navigation';
import { notify } from '@/utils/notify';

export default function ChangePasswordScreen() {
  const t = useTheme();
  const { user, signOutApp } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [currentPasswordError, setCurrentPasswordError] = useState<string | null>(null);
  const [newPasswordError, setNewPasswordError] = useState<string | null>(null);
  const [confirmPasswordError, setConfirmPasswordError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    setCurrentPasswordError(null);
    setNewPasswordError(null);
    setConfirmPasswordError(null);
    setError(null);

    let hasError = false;

    const currentErr = validateLoginPassword(currentPassword);
    if (currentErr) {
      setCurrentPasswordError(currentErr);
      hasError = true;
    }

    const newErr = validateNewPassword(newPassword);
    if (newErr) {
      setNewPasswordError(newErr);
      hasError = true;
    } else if (newPassword === currentPassword) {
      setNewPasswordError(strings.password.mustDiffer);
      hasError = true;
    }

    if (newPassword !== confirmPassword) {
      setConfirmPasswordError(strings.password.mismatch);
      hasError = true;
    }

    if (hasError) return;

    setLoading(true);
    try {
      // Step 1: Verify current password by re-authenticating
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user?.email ?? '',
        password: currentPassword,
      });

      if (signInError) {
        setCurrentPasswordError(
          isInvalidCredentials(signInError) ? strings.password.currentWrong : signInErrorMessage(signInError),
        );
        return;
      }

      // Step 2: Update to new password
      const { error: updateError } = await supabase.auth.updateUser({
        password: newPassword,
      });

      if (updateError) {
        setError(passwordResetErrorMessage(updateError));
        return;
      }

      notify.success(strings.password.changed, strings.password.signInAgain);

      // Sign out and route back to the login screen so the user re-authenticates
      // with the NEW password. Logging in is the flow where iOS/password managers
      // reliably offer to UPDATE the saved credential (change-password screens
      // don't trigger that heuristic). The (app) layout guard redirects to
      // /login automatically once the user becomes null. Other devices are
      // signed out too: whoever knew the old password loses access.
      await signOutOtherDevices();
      await signOutApp();
    } catch (e) {
      setError(apiErrorMessage(e, strings.password.changeFailed));
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top', 'bottom']}>
      <View style={[styles.topBar, { borderBottomColor: t.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.common.back}
          onPress={() => goBackOr(router, '/profile')}
          style={styles.iconBtn}
        >
          <ArrowLeft size={22} color={t.foreground} />
        </Pressable>
        <Text style={[styles.topTitle, { color: t.foreground }]} accessibilityRole="header">
          {strings.password.changeTitle}
        </Text>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[styles.hint, { color: t.mutedForeground }]}>
            {strings.password.changeIntro}
          </Text>

          <Input
            label={strings.fields.currentPassword}
            value={currentPassword}
            onChangeText={setCurrentPassword}
            placeholder="••••••••"
            secureTextEntry
            secureToggle
            autoComplete="current-password"
            textContentType="password"
            error={currentPasswordError ?? undefined}
          />

          <View style={[styles.divider, { backgroundColor: t.border }]} />

          <Input
            label={strings.fields.newPassword}
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="••••••••"
            secureTextEntry
            secureToggle
            autoComplete="password"
            textContentType="password"
            error={newPasswordError ?? undefined}
          />

          <PasswordStrengthMeter password={newPassword} />

          <Input
            label={strings.fields.newPasswordAgain}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="••••••••"
            secureTextEntry
            secureToggle
            autoComplete="password"
            textContentType="password"
            error={confirmPasswordError ?? undefined}
          />

          {error ? (
            <Text style={{ color: t.destructive }} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}

          <Button
            size="lg"
            loading={loading}
            onPress={onSubmit}
            accessibilityLabel={strings.password.update}
            style={{ marginTop: Spacing.two }}
          >
            {strings.password.update}
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { padding: Spacing.two },
  topTitle: { fontSize: 18, fontWeight: '700' },
  body: {
    padding: Spacing.five,
    gap: Spacing.four,
  },
  hint: {
    fontSize: 14,
    lineHeight: 20,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: Spacing.one,
  },
});
