/**
 * Email verification screen.
 *
 * Reached three ways:
 *   • Right after sign-up when email confirmation is enabled (no session yet):
 *     `/verify-email?email=…&sent=1` (starts the 60 s resend cooldown).
 *   • From login when sign-in fails with `email_not_confirmed`:
 *     `/verify-email?email=…` (cooldown starts at 0 so the user can resend right away).
 *   • From the confirmation email's universal link:
 *     `https://splitsnap.borak.dev/verify-email?token_hash=…&type=email`
 *     (`splitsnap://verify-email?…` in dev builds). Verifies the token immediately,
 *     which signs the user in and hands off to the app layout (onboarding or groups).
 */

import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { href } from '@/lib/href';
import { ArrowLeft } from '@/lib/icons';
import { resendConfirmationEmail, verifyEmailCode, verifyEmailLink } from '@/services/auth';
import {
  emailVerificationErrorMessage,
  parseEmailVerificationParams,
} from '@/utils/onboarding';
import {
  RESEND_COOLDOWN_SECONDS,
  sanitizeOtpInput,
  validateOtpCode,
} from '@/utils/password-reset';
import { notify } from '@/utils/notify';

export default function VerifyEmailScreen() {
  const t = useTheme();
  const params = useLocalSearchParams<{
    email?: string;
    sent?: string;
    token_hash?: string;
    type?: string;
  }>();
  const { initializing, refreshSession } = useAuth();

  const email = typeof params.email === 'string' ? params.email.trim() : '';
  const initialSent = params.sent === '1';

  // Key link verification by token_hash so a second link opened while this
  // screen is still mounted verifies cleanly instead of being ignored.
  const requestedToken = useRef<string | null>(null);
  const tokenHash = parseEmailVerificationParams(params)?.tokenHash ?? null;
  const link = useMemo(() => (tokenHash ? { tokenHash } : null), [tokenHash]);
  const [linkResult, setLinkResult] = useState<{
    token: string;
    ok: boolean;
    error: string | null;
  } | null>(null);

  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState(initialSent ? RESEND_COOLDOWN_SECONDS : 0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  useEffect(() => {
    if (!link || initializing || requestedToken.current === link.tokenHash) return;
    const token = link.tokenHash;
    requestedToken.current = token;
    (async () => {
      const { user: verified, error: err } = await verifyEmailLink(token);
      if (err || !verified) {
        setLinkResult({ token, ok: false, error: emailVerificationErrorMessage(err) });
        return;
      }
      setLinkResult({ token, ok: true, error: null });
      await refreshSession();
      router.replace(href('/groups'));
    })();
  }, [link, initializing, refreshSession]);

  async function onVerifyCode() {
    setError(null);
    setCodeError(null);
    const codeErr = validateOtpCode(code);
    if (codeErr) {
      setCodeError(codeErr);
      return;
    }

    setVerifying(true);
    try {
      const { user: verified, error: err } = await verifyEmailCode(email, code);
      if (err || !verified) {
        setCodeError(
          err?.code === 'otp_expired'
            ? strings.auth.codeWrong
            : emailVerificationErrorMessage(err),
        );
        return;
      }
      await refreshSession();
      router.replace(href('/groups'));
    } finally {
      setVerifying(false);
    }
  }

  async function onResend() {
    if (!email || cooldown > 0 || resending) return;
    setError(null);
    setResending(true);
    try {
      const { error: err } = await resendConfirmationEmail(email);
      if (err) {
        setError(emailVerificationErrorMessage(err));
        return;
      }
      setCooldown(RESEND_COOLDOWN_SECONDS);
      notify.success(strings.auth.emailSent, strings.auth.newVerificationSent);
    } finally {
      setResending(false);
    }
  }

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace(href('/login'));
  }

  // Link verification flow
  if (link) {
    const result = linkResult?.token === link.tokenHash ? linkResult : null;
    if (!result || result.ok) {
      return (
        <View style={[styles.center, { backgroundColor: t.background }]}>
          <ActivityIndicator size="large" accessibilityLabel={strings.auth.verifying} />
          <Text style={[styles.hint, { color: t.mutedForeground, marginTop: Spacing.four }]}>
            {strings.auth.verifying}
          </Text>
        </View>
      );
    }

    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top', 'bottom']}>
        <View style={styles.invalid}>
          <Text style={[styles.title, { color: t.foreground }]} accessibilityRole="header">
            {strings.auth.linkInvalid}
          </Text>
          <Text style={[styles.hint, { color: t.mutedForeground, textAlign: 'center' }]}>
            {result.error}
          </Text>
          <Button
            size="lg"
            onPress={() => router.replace(href('/login'))}
            accessibilityLabel={strings.auth.backToSignIn}
          >
            {strings.auth.backToSignIn}
          </Button>
        </View>
      </SafeAreaView>
    );
  }

  // Opened without a link and without an email to confirm
  if (!email) {
    return <Redirect href={href('/login')} />;
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top', 'bottom']}>
      <View style={[styles.topBar, { borderBottomColor: t.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={strings.common.back} onPress={goBack} style={styles.iconBtn}>
          <ArrowLeft size={22} color={t.foreground} />
        </Pressable>
        <Text style={[styles.topTitle, { color: t.foreground }]} accessibilityRole="header">
          {strings.auth.verifyTitle}
        </Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={[styles.hint, { color: t.mutedForeground }]}>
            {strings.auth.verifyHint.before}
            <Text style={{ color: t.foreground, fontWeight: '600' }}>{email}</Text>
            {strings.auth.verifyHint.after}
          </Text>

          <Input
            label={strings.auth.verificationCode}
            testID="verify-email-code"
            value={code}
            onChangeText={(v) => setCode(sanitizeOtpInput(v))}
            placeholder="123456"
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            returnKeyType="done"
            onSubmitEditing={onVerifyCode}
            error={codeError ?? undefined}
          />

          {error ? (
            <Text style={{ color: t.destructive }} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}

          <Button
            size="lg"
            loading={verifying}
            onPress={onVerifyCode}
            accessibilityLabel={strings.auth.verifyCode}
            style={{ marginTop: Spacing.two }}
          >
            {strings.auth.verifyCode}
          </Button>

          <Button
            variant="ghost"
            loading={resending}
            disabled={cooldown > 0 || resending}
            onPress={onResend}
            accessibilityLabel={strings.auth.resendVerification}
          >
            {cooldown > 0 ? strings.auth.resendIn(cooldown) : strings.auth.resend}
          </Button>

          <Text style={[styles.note, { color: t.mutedForeground }]}>
            {strings.auth.checkSpam}
          </Text>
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
  note: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
});
