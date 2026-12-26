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
    notify.success('Hesabınız silindi', 'Kişisel bilgileriniz kaldırıldı.');
  }

  async function handlePasswordDelete() {
    setConfirmError(null);
    const trimmedPassword = password.trim();

    if (!trimmedPassword) {
      setConfirmError('Lütfen şifrenizi girin.');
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
            ? 'Şifre hatalı. Lütfen tekrar deneyin.'
            : signInErrorMessage(authError),
        );
        return;
      }

      await finishDeletion();
    } catch (e) {
      setConfirmError(apiErrorMessage(e, 'Hesabınız silinemedi. Lütfen tekrar deneyin.'));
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
      setConfirmError(apiErrorMessage(e, 'Hesabınız silinemedi. Lütfen tekrar deneyin.'));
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
        setConfirmError('Lütfen silmek istediğiniz mevcut Google hesabıyla doğrulama yapın.');
        return;
      }

      await finishDeletion();
    } catch (e) {
      setConfirmError(apiErrorMessage(e, 'Hesabınız silinemedi. Lütfen tekrar deneyin.'));
    } finally {
      setLoading(false);
    }
  }

  const confirmStepTitle =
    confirmMode === 'password' ? 'Şifre Doğrulama' : 'Kimlik Doğrulama';
  const warningNextLabel =
    confirmMode === 'password' ? 'Anladım, Şifre Adımına Geç' : 'Anladım, Doğrulama Adımına Geç';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top', 'bottom']}>
      {/* Header */}
      <View style={[styles.topBar, { borderBottomColor: t.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Geri"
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
          {step === 'warning' ? 'Hesabı Kapat ve Sil' : confirmStepTitle}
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
                Bunu yapmak istediğinizden emin misiniz?
              </Text>

              <Text style={[styles.warnDesc, { color: t.mutedForeground }]}>
                Hesabınızı silmek kalıcı bir işlemdir ve aşağıdaki sonuçları doğuracaktır:
              </Text>

              <View style={styles.bulletList}>
                <View style={styles.bulletRow}>
                  <Text style={[styles.bulletPoint, { color: t.destructive }]}>•</Text>
                  <Text style={[styles.bulletText, { color: t.foreground }]}>
                    Profiliniz, kayıtlı kişisel bilgileriniz ve ayarlarınız kalıcı olarak veritabanımızdan silinir.
                  </Text>
                </View>
                <View style={styles.bulletRow}>
                  <Text style={[styles.bulletPoint, { color: t.destructive }]}>•</Text>
                  <Text style={[styles.bulletText, { color: t.foreground }]}>
                    {'Katıldığınız gruplardaki harcama geçmişiniz ve borç/alacak kayıtlarınız korunur ancak isminiz anonimleştirilir ("Silinmiş Kullanıcı").'}
                  </Text>
                </View>
                <View style={styles.bulletRow}>
                  <Text style={[styles.bulletPoint, { color: t.destructive }]}>•</Text>
                  <Text style={[styles.bulletText, { color: t.foreground }]}>
                    Bu işlem geri alınamaz. Hesabınızı sildikten sonra aynı bilgilerle sisteme tekrar giriş yapamaz veya verilerinizi kurtaramazsınız.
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
                Güvenliğiniz için şifrenizi doğrulayın
              </Text>
              <Text style={[styles.formDesc, { color: t.mutedForeground }]}>
                Hesabınızı kalıcı olarak silmek için lütfen mevcut şifrenizi girerek onaylayın.
              </Text>

              <Input
                label="Mevcut Şifreniz"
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
                Hesabımı Kalıcı Olarak Sil
              </Button>
            </View>
          ) : confirmMode === 'apple' ? (
            <View style={styles.content}>
              <Text style={[styles.formTitle, { color: t.foreground }]}>
                Apple ile Kimliğinizi Doğrulayın
              </Text>
              <Text style={[styles.formDesc, { color: t.mutedForeground }]}>
                Hesabınızı kalıcı olarak silmek ve Apple ile Giriş bağlantısını iptal etmek için
                aşağıdaki düğmeye dokunarak Apple kimliğinizi yeniden doğrulayın.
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
                Apple ile Doğrula ve Hesabı Sil
              </Button>
            </View>
          ) : (
            <View style={styles.content}>
              <Text style={[styles.formTitle, { color: t.foreground }]}>
                Google ile Kimliğinizi Doğrulayın
              </Text>
              <Text style={[styles.formDesc, { color: t.mutedForeground }]}>
                Hesabınızı kalıcı olarak silmek için lütfen Google hesabınızla kimliğinizi yeniden
                doğrulayın.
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
                Google ile Doğrula ve Hesabı Sil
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
