import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { href } from '@/lib/href';
import { ArrowLeft } from '@/lib/icons';
import { requestPasswordReset, verifyRecoveryCode } from '@/services/auth';
import { pendingRecoveryStore } from '@/stores/pending-recovery-store';
import {
  passwordResetErrorMessage,
  RESEND_COOLDOWN_SECONDS,
  sanitizeOtpInput,
  validateOtpCode,
} from '@/utils/password-reset';
import { validateEmail } from '@/utils/validation';

type Step = 'email' | 'code';

export default function ForgotPasswordScreen() {
  const t = useTheme();
  const params = useLocalSearchParams<{ email?: string }>();
  const initialEmail = typeof params.email === 'string' ? params.email : '';

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [emailError, setEmailError] = useState<string | null>(null);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  async function sendEmail() {
    setError(null);
    setEmailError(null);
    const emailErr = validateEmail(email);
    if (emailErr) {
      setEmailError(emailErr);
      return;
    }

    setSending(true);
    try {
      const { error: err } = await requestPasswordReset(email.trim());
      if (err) {
        setError(passwordResetErrorMessage(err));
        return;
      }
      setStep('code');
      setCode('');
      setCodeError(null);
      setCooldown(RESEND_COOLDOWN_SECONDS);
    } finally {
      setSending(false);
    }
  }

  async function verifyCode() {
    setError(null);
    setCodeError(null);
    const codeErr = validateOtpCode(code);
    if (codeErr) {
      setCodeError(codeErr);
      return;
    }

    setVerifying(true);
    try {
      const { user, error: err } = await verifyRecoveryCode(email.trim(), code);
      if (err || !user) {
        setCodeError(
          err?.code === 'otp_expired'
            ? strings.auth.codeWrong
            : passwordResetErrorMessage(err),
        );
        return;
      }
      pendingRecoveryStore.set(user.id);
      router.replace(href('/reset-password'));
    } finally {
      setVerifying(false);
    }
  }

  function goBack() {
    if (step === 'code') {
      setStep('email');
      setError(null);
      return;
    }
    if (router.canGoBack()) router.back();
    else router.replace(href('/login'));
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top', 'bottom']}>
      <View style={[styles.topBar, { borderBottomColor: t.border }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={strings.common.back} onPress={goBack} style={styles.iconBtn}>
          <ArrowLeft size={22} color={t.foreground} />
        </Pressable>
        <Text style={[styles.topTitle, { color: t.foreground }]} accessibilityRole="header">
          {strings.auth.forgotPassword}
        </Text>
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {step === 'email' ? (
            <>
              <Text style={[styles.hint, { color: t.mutedForeground }]}>
                {strings.auth.resetIntro}
              </Text>
              <Input
                label={strings.fields.email}
                testID="forgot-email"
                value={email}
                onChangeText={setEmail}
                placeholder={strings.fields.emailPlaceholder}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="username"
                returnKeyType="send"
                onSubmitEditing={sendEmail}
                error={emailError ?? undefined}
              />
              {error ? (
                <Text style={{ color: t.destructive }} accessibilityRole="alert">
                  {error}
                </Text>
              ) : null}
              <Button
                size="lg"
                loading={sending}
                onPress={sendEmail}
                accessibilityLabel={strings.auth.sendReset}
                style={{ marginTop: Spacing.two }}
              >
                {strings.auth.sendReset}
              </Button>
            </>
          ) : (
            <>
              <Text style={[styles.hint, { color: t.mutedForeground }]}>
                {strings.auth.resetSent.before}
                <Text style={{ color: t.foreground, fontWeight: '600' }}>{email.trim()}</Text>
                {strings.auth.resetSent.after}
              </Text>
              <Input
                label={strings.auth.code}
                testID="forgot-code"
                value={code}
                onChangeText={(v) => setCode(sanitizeOtpInput(v))}
                placeholder="123456"
                keyboardType="number-pad"
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                returnKeyType="done"
                onSubmitEditing={verifyCode}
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
                onPress={verifyCode}
                accessibilityLabel={strings.auth.verifyCode}
                style={{ marginTop: Spacing.two }}
              >
                {strings.auth.verifyCode}
              </Button>
              <Button
                variant="ghost"
                loading={sending}
                disabled={cooldown > 0 || sending}
                onPress={sendEmail}
                accessibilityLabel={strings.auth.resendReset}
              >
                {cooldown > 0 ? strings.auth.resendIn(cooldown) : strings.auth.resend}
              </Button>
              <Text style={[styles.note, { color: t.mutedForeground }]}>
                {strings.auth.checkSpam}
              </Text>
            </>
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
    gap: Spacing.four,
  },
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
