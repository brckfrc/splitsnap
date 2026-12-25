import { strings } from '@/i18n';
import { ArrowLeft, Trash2 } from '@/lib/icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { supabase } from '@/lib/supabase';
import { deleteAccount } from '@/services/account';
import {
  requestAppleRevocationCode,
  revokeGoogleBestEffort,
  signInWithGoogle,
} from '@/services/auth';
import { apiErrorMessage } from '@/utils/api-errors';
import { isInvalidCredentials, signInErrorMessage } from '@/utils/auth-errors';
import {
  hasAppleProvider,
  hasGoogleProvider,
  hasPasswordProvider,
  socialAuthErrorMessage,
} from '@/utils/social-auth';
import { goBackOr } from '@/utils/navigation';
import { notify } from '@/utils/notify';

type DeleteStep = 'warning' | 'confirm';

export default function DeleteAccountScreen() {
  const t = useTheme();
  const { user, signOutApp } = useAuth();

  const providers = user?.providers ?? [];
  const usesApple = hasAppleProvider(providers);
  const usesGoogle = hasGoogleProvider(providers);
  const usesPassword = hasPasswordProvider(providers);

  // Apple Guideline 5.1.1(v): any account with an Apple identity must revoke
  // its Apple token on deletion, so Apple re-auth takes priority in Step 2.
  const confirmMode: 'apple' | 'password' | 'google' = usesApple
    ? 'apple'
    : usesPassword
      ? 'password'
      : 'google';

  const [step, setStep] = useState<DeleteStep>('warning');
  const [password, setPassword] = useState('');
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function finishDeletion(appleAuthorizationCode?: string) {
    await deleteAccount(appleAuthorizationCode ? { appleAuthorizationCode } : undefined);
    if (usesGoogle) {
      await revokeGoogleBestEffort();
    }
    await signOutApp();
    // Shown over the login screen: the toast lives above the navigator.
    notify.success(strings.deleteAccount.deleted, strings.deleteAccount.deletedText);
  }

  async function handlePasswordDelete() {
    setConfirmError(null);
    const trimmedPassword = password.trim();

    if (!trimmedPassword) {
      setConfirmError(strings.deleteAccount.enterPassword);
      return;
    }

    setLoading(true);
    try {
      const { error: authError } = await supabase.auth.signInWithPassword({
        email: user?.email ?? '',
        password: trimmedPassword,
      });

      if (authError) {
        setConfirmError(
          isInvalidCredentials(authError)
            ? strings.deleteAccount.wrongPassword
            : signInErrorMessage(authError),
        );
        return;
      }

      await finishDeletion();
    } catch (e) {
      setConfirmError(apiErrorMessage(e, strings.deleteAccount.failed));
    } finally {
      setLoading(false);
    }
  }

  async function handleAppleDelete() {
    setConfirmError(null);
    setLoading(true);
    try {
      const { authorizationCode, cancelled, error } = await requestAppleRevocationCode();
      if (cancelled) return;
      if (error || !authorizationCode) {
        setConfirmError(socialAuthErrorMessage(error));
        return;
      }

      await finishDeletion(authorizationCode);
    } catch (e) {
      setConfirmError(apiErrorMessage(e, strings.deleteAccount.failed));
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogleDelete() {
    setConfirmError(null);
    setLoading(true);
    try {
      const result = await signInWithGoogle();
      if (result.cancelled) return;
      if (result.error || !result.user) {
        setConfirmError(socialAuthErrorMessage(result.error));
        return;
      }
      if (user && result.user.id !== user.id) {
        setConfirmError(strings.deleteAccount.useSameGoogleAccount);
        return;
      }

      await finishDeletion();
    } catch (e) {
      setConfirmError(apiErrorMessage(e, strings.deleteAccount.failed));
    } finally {
      setLoading(false);
    }
  }

  const confirmStepTitle =
    confirmMode === 'password' ? strings.deleteAccount.passwordStep : strings.deleteAccount.identityStep;
  const warningNextLabel =
    confirmMode === 'password' ? strings.deleteAccount.toPasswordStep : strings.deleteAccount.toIdentityStep;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={[styles.topBar, { borderBottomColor: t.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.common.back}
          onPress={() => {
            if (step === 'confirm') {
              setStep('warning');
              setPassword('');
              setConfirmError(null);
            } else {
              goBackOr(router, '/profile');
            }
          }}
          style={styles.iconBtn}
        >
          <ArrowLeft size={22} color={t.foreground} />
        </Pressable>
        <Text style={[styles.topTitle, { color: t.foreground }]} accessibilityRole="header">
          {step === 'warning' ? strings.profile.closeAccount : confirmStepTitle}
        </Text>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {step === 'warning' ? (
            <View style={styles.content}>
              <View style={styles.warnIconWrapper}>
                <View style={[styles.warnIconBox, { backgroundColor: `${t.destructive}1A` }]}>
                  <Trash2 size={40} color={t.destructive} />
                </View>
              </View>

              <Text style={[styles.warnTitle, { color: t.foreground }]}>
                {strings.deleteAccount.sure}
              </Text>

              <Text style={[styles.warnDesc, { color: t.mutedForeground }]}>
                {strings.deleteAccount.consequences}
              </Text>

              <View style={styles.bulletList}>
                <View style={styles.bulletRow}>
                  <Text style={[styles.bulletPoint, { color: t.destructive }]}>•</Text>
                  <Text style={[styles.bulletText, { color: t.foreground }]}>
                    {strings.deleteAccount.consequenceData}
                  </Text>
                </View>
                <View style={styles.bulletRow}>
                  <Text style={[styles.bulletPoint, { color: t.destructive }]}>•</Text>
                  <Text style={[styles.bulletText, { color: t.foreground }]}>
                    {strings.deleteAccount.consequenceGroups}
                  </Text>
                </View>
                <View style={styles.bulletRow}>
                  <Text style={[styles.bulletPoint, { color: t.destructive }]}>•</Text>
                  <Text style={[styles.bulletText, { color: t.foreground }]}>
                    {strings.deleteAccount.consequenceFinal}
                  </Text>
                </View>
              </View>

              <Button
                variant="destructive"
                onPress={() => setStep('confirm')}
                style={styles.actionBtn}
              >
                {warningNextLabel}
              </Button>
            </View>
          ) : confirmMode === 'password' ? (
            <View style={styles.content}>
              <Text style={[styles.formTitle, { color: t.foreground }]}>
                {strings.deleteAccount.verifyPassword}
              </Text>
              <Text style={[styles.formDesc, { color: t.mutedForeground }]}>
                {strings.deleteAccount.verifyPasswordText}
              </Text>

              <Input
                label={strings.deleteAccount.yourCurrentPassword}
                placeholder="••••••••"
                secureTextEntry
                secureToggle
                value={password}
                onChangeText={setPassword}
                autoCapitalize="none"
                autoCorrect={false}
                error={confirmError ?? undefined}
              />

              <Button
                variant="destructive"
                loading={loading}
                disabled={!password.trim()}
                onPress={handlePasswordDelete}
                style={styles.actionBtn}
              >
                {strings.deleteAccount.deleteForever}
              </Button>
            </View>
          ) : confirmMode === 'apple' ? (
            <View style={styles.content}>
              <Text style={[styles.formTitle, { color: t.foreground }]}>
                {strings.deleteAccount.appleTitle}
              </Text>
              <Text style={[styles.formDesc, { color: t.mutedForeground }]}>
                {strings.deleteAccount.appleText}
              </Text>

              {confirmError ? (
                <Text style={{ color: t.destructive }} accessibilityRole="alert">
                  {confirmError}
                </Text>
              ) : null}

              <Button
                variant="destructive"
                loading={loading}
                onPress={handleAppleDelete}
                style={styles.actionBtn}
              >
                {strings.deleteAccount.appleButton}
              </Button>
            </View>
          ) : (
            <View style={styles.content}>
              <Text style={[styles.formTitle, { color: t.foreground }]}>
                {strings.deleteAccount.googleTitle}
              </Text>
              <Text style={[styles.formDesc, { color: t.mutedForeground }]}>
                {strings.deleteAccount.googleText}
              </Text>

              {confirmError ? (
                <Text style={{ color: t.destructive }} accessibilityRole="alert">
                  {confirmError}
                </Text>
              ) : null}

              <Button
                variant="destructive"
                loading={loading}
                onPress={handleGoogleDelete}
                style={styles.actionBtn}
              >
                {strings.deleteAccount.googleButton}
              </Button>
            </View>
          )}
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
    flexGrow: 1,
  },
  content: {
    flex: 1,
    gap: Spacing.five,
  },
  warnIconWrapper: {
    alignItems: 'center',
    marginVertical: Spacing.four,
  },
  warnIconBox: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warnTitle: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 28,
  },
  warnDesc: {
    fontSize: 16,
    lineHeight: 22,
    textAlign: 'center',
  },
  bulletList: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.one,
  },
  bulletRow: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  bulletPoint: {
    fontSize: 18,
    lineHeight: 20,
  },
  bulletText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  formTitle: {
    fontSize: 20,
    fontWeight: '700',
  },
  formDesc: {
    fontSize: 15,
    lineHeight: 20,
    marginBottom: Spacing.two,
  },
  actionBtn: {
    marginTop: Spacing.four,
  },
});
