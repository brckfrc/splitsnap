/**
 * Set-new-password screen.
 *
 * Reached two ways:
 *   • The recovery email's button: https://splitsnap.borak.dev/reset-password?token_hash=…&type=recovery
 *     (universal link; `splitsnap://reset-password?…` in dev builds). The token is verified here,
 *     which signs the user in.
 *   • forgot-password.tsx after a correct code, or the (app) layout redirect while a recovery is
 *     pending (see pending-recovery-store.ts).
 *
 * Until a new password is saved the user cannot enter the app; "Vazgeç" signs them out.
 * Saving signs out everywhere and returns to the login form with the e-mail prefilled.
 */

import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordStrengthMeter } from '@/components/ui/password-strength-meter';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { href } from '@/lib/href';
import { setNewPassword, verifyRecoveryLink } from '@/services/auth';
import { pendingRecoveryStore } from '@/stores/pending-recovery-store';
import { notify } from '@/utils/notify';
import { parseRecoveryParams, passwordResetErrorMessage } from '@/utils/password-reset';
import { validateNewPassword } from '@/utils/validation';

type Phase = 'verifying' | 'form' | 'invalid';

export default function ResetPasswordScreen() {
  const t = useTheme();
  const params = useLocalSearchParams<{ token_hash?: string; type?: string }>();
  const { user, initializing, signOutApp } = useAuth();
  // Token of the last link sent for verification. A second link can arrive
  // while this screen is still mounted (same route, new params), so the result
  // is kept per token rather than as a one-shot flag.
  const requestedToken = useRef<string | null>(null);

  const tokenHash = parseRecoveryParams(params)?.tokenHash ?? null;
  const link = useMemo(() => (tokenHash ? { tokenHash } : null), [tokenHash]);
  const [linkResult, setLinkResult] = useState<{ token: string; ok: boolean; error: string | null } | null>(
    null,
  );
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // Wait for the stored session to load first: the auth context clears the
  // pending flag when it finds no session, and that must not run after we set it.
  useEffect(() => {
    if (!link || initializing || requestedToken.current === link.tokenHash) return;
    const token = link.tokenHash;
    requestedToken.current = token;
    (async () => {
      const { user: recovered, error: err } = await verifyRecoveryLink(token);
      if (err || !recovered) {
        setLinkResult({ token, ok: false, error: passwordResetErrorMessage(err) });
        return;
      }
      pendingRecoveryStore.set(recovered.id);
      setLinkResult({ token, ok: true, error: null });
    })();
  }, [link, initializing]);

  const result = link && linkResult?.token === link.tokenHash ? linkResult : null;
  const linkError = result?.error ?? null;

  let phase: Phase | 'leave';
  if (link) {
    phase = !result ? 'verifying' : result.ok ? 'form' : 'invalid';
  } else if (initializing) {
    phase = 'verifying';
  } else if (user && pendingRecoveryStore.isPendingFor(user.id)) {
    phase = 'form';
  } else {
    // Opened without a link and with nothing pending: nothing to do here.
    phase = 'leave';
  }

  async function onSubmit() {
    setPasswordError(null);
    setConfirmError(null);
    setError(null);

    const pwErr = validateNewPassword(password);
    if (pwErr) setPasswordError(pwErr);
    const mismatch = password !== confirm;
    if (mismatch) setConfirmError(strings.password.mismatch);
    if (pwErr || mismatch) return;

    setSaving(true);
    try {
      const { error: err } = await setNewPassword(password);
      if (err) {
        if (err.code === 'same_password' || err.code === 'weak_password') {
          setPasswordError(passwordResetErrorMessage(err));
        } else {
          setError(passwordResetErrorMessage(err));
        }
        return;
      }
      pendingRecoveryStore.clear();
      notify.success(strings.password.changed, strings.auth.signInWithNewPassword);
      // Sign out everywhere and sign in again, as change-password.tsx does:
      // the login form is where iOS offers to update the saved password, which
      // for someone who forgot theirs is most likely the stale one. Leave the
      // screen before signing out so the no-session redirect doesn't drop the
      // prefilled e-mail.
      const email = user?.email ?? '';
      router.replace(href(`/login?email=${encodeURIComponent(email)}`));
      await signOutApp();
    } finally {
      setSaving(false);
    }
  }

  async function onCancel() {
    setLeaving(true);
    try {
      await signOutApp();
    } finally {
      setLeaving(false);
      router.replace(href('/login'));
    }
  }

  if (phase === 'leave') {
    return <Redirect href={href('/')} />;
  }

  if (phase === 'verifying') {
    return (
      <View style={[styles.center, { backgroundColor: t.background }]}>
        <ActivityIndicator size="large" accessibilityLabel={strings.auth.verifyingLink} />
        <Text style={[styles.hint, { color: t.mutedForeground, marginTop: Spacing.four }]}>
          {strings.auth.verifyingLink}
        </Text>
      </View>
    );
  }

  if (phase === 'invalid') {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top', 'bottom']}>
        <View style={styles.invalid}>
          <Text style={[styles.title, { color: t.foreground }]} accessibilityRole="header">
            {strings.auth.linkInvalid}
          </Text>
          <Text style={[styles.hint, { color: t.mutedForeground, textAlign: 'center' }]}>
            {linkError}
          </Text>
          <Button
            size="lg"
            onPress={() => router.replace(href('/forgot-password'))}
            accessibilityLabel={strings.auth.requestNewReset}
          >
            {strings.auth.requestNewReset}
          </Button>
          <Button variant="ghost" onPress={() => router.replace(href('/'))} accessibilityLabel={strings.auth.backToSignIn}>
            {strings.auth.backToSignIn}
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top', 'bottom']}>
      <View style={[styles.topBar, { borderBottomColor: t.border }]}>
        <Text style={[styles.topTitle, { color: t.foreground }]} accessibilityRole="header">
          {strings.auth.resetTitle}
        </Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={[styles.hint, { color: t.mutedForeground }]}>
            {user?.email ? (
              <>
                {strings.auth.resetFor.before}
                <Text style={{ color: t.foreground, fontWeight: '600' }}>{user.email}</Text>
                {strings.auth.resetFor.after}
              </>
            ) : (
              strings.auth.resetForAccount
            )}
          </Text>

          <Input
            label={strings.fields.newPassword}
            testID="reset-password"
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
            secureToggle
            autoComplete="password"
            textContentType="password"
            error={passwordError ?? undefined}
          />

          <PasswordStrengthMeter password={password} />

          <Input
            label={strings.fields.newPasswordAgain}
            testID="reset-password-confirm"
            value={confirm}
            onChangeText={setConfirm}
            placeholder="••••••••"
            secureTextEntry
            secureToggle
            autoComplete="password"
            textContentType="password"
            returnKeyType="done"
            onSubmitEditing={onSubmit}
            error={confirmError ?? undefined}
          />

          {error ? (
            <Text style={{ color: t.destructive }} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}

          <Button
            size="lg"
            loading={saving}
            disabled={leaving}
            onPress={onSubmit}
            accessibilityLabel={strings.auth.savePassword}
            style={{ marginTop: Spacing.two }}
          >
            {strings.auth.savePassword}
          </Button>
          <Button
            variant="ghost"
            loading={leaving}
            disabled={saving}
            onPress={onCancel}
            accessibilityLabel={strings.auth.leaveReset}
          >
            {strings.common.dismiss}
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.six },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.five,
    paddingVertical: Spacing.four,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  topTitle: { fontSize: 18, fontWeight: '700' },
  body: {
    padding: Spacing.five,
    gap: Spacing.four,
  },
  invalid: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.six,
    gap: Spacing.four,
    maxWidth: 400,
    width: '100%',
    alignSelf: 'center',
  },
  title: { fontSize: 22, fontWeight: '700', textAlign: 'center' },
  hint: {
    fontSize: 14,
    lineHeight: 20,
  },
});
