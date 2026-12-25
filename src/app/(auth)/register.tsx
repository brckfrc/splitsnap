import { Link, router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { SocialSignInButtons } from '@/components/social-sign-in-buttons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { PasswordStrengthMeter } from '@/components/ui/password-strength-meter';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { href } from '@/lib/href';
import { signUp } from '@/services/auth';
import { signUpErrorMessage } from '@/utils/auth-errors';
import {
  validateDisplayName,
  validateEmail,
  validateNewPassword,
} from '@/utils/validation';

export const PRIVACY_POLICY_URL = 'https://splitsnap.borak.dev/privacy';

export default function RegisterScreen() {
  const t = useTheme();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState(false);

  async function onSubmit() {
    setError(null);
    setNameError(null);
    setEmailError(null);
    setPasswordError(null);

    const nameErr = validateDisplayName(name);
    const emailErr = validateEmail(email);
    const passwordErr = validateNewPassword(password);
    if (nameErr) setNameError(nameErr);
    if (emailErr) setEmailError(emailErr);
    if (passwordErr) setPasswordError(passwordErr);
    if (nameErr || emailErr || passwordErr) return;

    setLoading(true);
    try {
      const trimmedEmail = email.trim();
      const { error: err, session } = await signUp(trimmedEmail, password, name.trim());
      if (err) {
        setError(signUpErrorMessage(err));
        return;
      }
      setPassword('');
      if (!session) {
        router.replace(href(`/verify-email?email=${encodeURIComponent(trimmedEmail)}&sent=1`));
        return;
      }
      router.replace(href('/groups'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top', 'bottom']}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.inner}>
            <Text style={[styles.h1, { color: t.foreground }]} accessibilityRole="header">
              {strings.auth.createAccount}
            </Text>
            <Text style={[styles.muted, { color: t.mutedForeground }]}>{strings.auth.welcome}</Text>

            <View style={styles.form}>
              <Input
                label={strings.fields.fullName}
                value={name}
                onChangeText={setName}
                placeholder={strings.fields.fullNamePlaceholder}
                autoComplete="name"
                textContentType="name"
                autoCapitalize="words"
                autoCorrect={false}
                error={nameError ?? undefined}
              />
              <Input
                label={strings.fields.email}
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
              {error ? (
                <Text style={{ color: t.destructive }} accessibilityRole="alert">
                  {error}
                </Text>
              ) : null}
              <Button
                size="lg"
                loading={loading}
                disabled={socialLoading}
                onPress={onSubmit}
                accessibilityLabel={strings.auth.signUp}
              >
                {strings.auth.signUp}
              </Button>
              <SocialSignInButtons
                mode="signup"
                disabled={loading}
                onLoadingChange={setSocialLoading}
                onSuccess={() => router.replace(href('/groups'))}
              />
              <Text style={[styles.privacyNote, { color: t.mutedForeground }]}>
                {strings.auth.privacyNote.before}
                <Text
                  accessibilityRole="link"
                  accessibilityLabel={strings.auth.privacyNote.link}
                  testID="register-privacy-link"
                  onPress={() => {
                    void WebBrowser.openBrowserAsync(PRIVACY_POLICY_URL);
                  }}
                  style={{ color: t.primary, fontWeight: '600' }}
                >
                  {strings.auth.privacyNote.link}
                </Text>
                {strings.auth.privacyNote.after}
              </Text>
            </View>

            <View style={styles.footer}>
              <Text style={{ color: t.mutedForeground }}>{strings.auth.haveAccount}{' '}</Text>
              <Link href={href('/login')} asChild>
                <Pressable accessibilityRole="link" accessibilityLabel={strings.auth.goToSignIn}>
                  <Text style={{ color: t.primary, fontWeight: '600' }}>{strings.auth.signInLink}</Text>
                </Pressable>
              </Link>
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
  h1: {
    fontSize: 30,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.5,
  },
  muted: {
    textAlign: 'center',
    fontSize: 15,
  },
  form: {
    gap: Spacing.four,
    marginTop: Spacing.four,
  },
  privacyNote: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
});
