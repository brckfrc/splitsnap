import { Link, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Image } from 'expo-image';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppVersionLabel } from '@/components/app-version-label';
import { SocialSignInButtons } from '@/components/social-sign-in-buttons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spacing } from '@/constants/theme';
import { useLoginLock } from '@/hooks/use-login-lock';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { href } from '@/lib/href';
import { signIn } from '@/services/auth';
import { isAuthRateLimited, isInvalidCredentials, signInErrorMessage } from '@/utils/auth-errors';
import { isEmailNotConfirmedError } from '@/utils/onboarding';
import { validateEmail, validateLoginPassword } from '@/utils/validation';

export default function LoginScreen() {
  const t = useTheme();
  // Prefilled after a password reset (reset-password.tsx passes the account's e-mail).
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState(false);
  const lock = useLoginLock();

  async function onSubmit() {
    setError(null);
    setEmailError(null);
    setPasswordError(null);

    const emailErr = validateEmail(email);
    const passwordErr = validateLoginPassword(password);
    if (emailErr) setEmailError(emailErr);
    if (passwordErr) setPasswordError(passwordErr);
    if (emailErr || passwordErr) return;

    setLoading(true);
    try {
      const trimmedEmail = email.trim();
      const { error: err } = await signIn(trimmedEmail, password);
      if (err) {
        if (isEmailNotConfirmedError(err)) {
          router.push(href(`/verify-email?email=${encodeURIComponent(trimmedEmail)}`));
          return;
        }
        if (isAuthRateLimited(err)) lock.recordFailure('rate-limited');
        else if (isInvalidCredentials(err)) lock.recordFailure('wrong-password');
        setError(signInErrorMessage(err));
        return;
      }
      lock.recordSuccess();
      router.replace(href('/groups'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.inner}>
            <Image
              source={require('../../../assets/icon/icon.png')}
              style={styles.logo}
              contentFit="contain"
            />
            <Text style={[styles.h1, { color: t.foreground }]} accessibilityRole="header">
              SplitSnap
            </Text>
            <Text style={[styles.muted, { color: t.mutedForeground }]}>
              {strings.auth.tagline}
            </Text>

            <View style={styles.form}>
              <Input
                label={strings.fields.email}
                testID="login-email"
                value={email}
                onChangeText={setEmail}
                placeholder={strings.fields.emailPlaceholder}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="username"
                error={emailError ?? undefined}
              />
              <Input
                label={strings.fields.password}
                testID="login-password"
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                secureTextEntry
                secureToggle
                autoComplete="current-password"
                textContentType="password"
                error={passwordError ?? undefined}
              />
              <Pressable
                accessibilityRole="link"
                accessibilityLabel={strings.auth.forgotPassword}
                testID="login-forgot-password"
                onPress={() =>
                  router.push(href(`/forgot-password?email=${encodeURIComponent(email.trim())}`))
                }
                style={styles.forgot}
                hitSlop={8}
              >
                <Text style={{ color: t.primary, fontWeight: '600' }}>{strings.auth.forgotPassword}</Text>
              </Pressable>
              {error ? (
                <Text style={{ color: t.destructive }} accessibilityRole="alert">
                  {error}
                </Text>
              ) : null}
              <Button
                size="lg"
                loading={loading}
                disabled={socialLoading || lock.secondsLeft > 0}
                onPress={onSubmit}
                accessibilityLabel={
                  lock.secondsLeft > 0 ? strings.auth.signInWait(lock.secondsLeft) : strings.auth.signIn
                }
              >
                {lock.secondsLeft > 0 ? strings.auth.retryIn(lock.secondsLeft) : strings.auth.signIn}
              </Button>
              <SocialSignInButtons
                mode="signin"
                disabled={loading}
                onLoadingChange={setSocialLoading}
                onSuccess={() => router.replace(href('/groups'))}
              />
            </View>

            <View style={styles.footer}>
              <Text style={{ color: t.mutedForeground }}>{strings.auth.noAccount}{' '}</Text>
              <Link href={href('/register')} asChild>
                <Pressable accessibilityRole="link" accessibilityLabel={strings.auth.goToSignUp}>
                  <Text style={{ color: t.primary, fontWeight: '600' }}>{strings.auth.signUpLink}</Text>
                </Pressable>
              </Link>
            </View>

            <View style={styles.version}>
              <AppVersionLabel faint />
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: Spacing.six,
    paddingVertical: Spacing.seven,
  },
  inner: {
    maxWidth: 400,
    width: '100%',
    alignSelf: 'center',
    gap: Spacing.five,
  },
  logo: {
    width: 120,
    height: 120,
    alignSelf: 'center',
  },
  h1: {
    fontSize: 30,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  muted: {
    textAlign: 'center',
    fontSize: 15,
    lineHeight: 22,
  },
  form: {
    gap: Spacing.four,
    marginTop: Spacing.four,
  },
  forgot: {
    alignSelf: 'flex-end',
    marginTop: -Spacing.two,
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
  version: {
    marginTop: Spacing.two,
    alignItems: 'center',
  },
});
