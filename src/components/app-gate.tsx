import { useEffect, useState } from 'react';
import { Keyboard, Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppVersionLabel } from '@/components/app-version-label';
import { Button } from '@/components/ui/button';
import { Spacing } from '@/constants/theme';
import { APP_STORE_URL, useAppConfigRefresh, useAppGate } from '@/hooks/use-app-gate';
import { useTheme } from '@/hooks/use-theme';
import { refreshAppConfig } from '@/services/app-config';

/**
 * Covers the whole app, sign-in included, when this build is no longer
 * supported or the backend is under planned maintenance. It lies on top of the
 * navigator instead of replacing it: the session and whatever was on the screen
 * are still there once it goes away.
 */
export function AppGateOverlay() {
  const t = useTheme();
  const gate = useAppGate();
  const [checking, setChecking] = useState(false);
  useAppConfigRefresh();

  const blocked = gate.kind !== 'open';
  useEffect(() => {
    // A field underneath may still hold the keyboard over the button.
    if (blocked) Keyboard.dismiss();
  }, [blocked]);

  if (gate.kind === 'open') return null;

  async function retry() {
    setChecking(true);
    try {
      await refreshAppConfig();
    } finally {
      setChecking(false);
    }
  }

  const updating = gate.kind === 'update-required';

  return (
    <View
      style={[StyleSheet.absoluteFill, { backgroundColor: t.background }]}
      accessibilityViewIsModal
      testID={`app-gate-${gate.kind}`}
    >
      <SafeAreaView style={styles.safe}>
        <View style={styles.body}>
          <Text style={styles.emoji}>{updating ? '✨' : '🛠️'}</Text>
          <Text style={[styles.title, { color: t.foreground }]} accessibilityRole="header">
            {updating ? 'Güncelleme gerekli' : 'Bakımdayız'}
          </Text>
          <Text style={[styles.text, { color: t.mutedForeground }]}>
            {updating
              ? 'SplitSnap’in bu sürümü artık desteklenmiyor. Devam etmek için App Store’dan güncelleyin. Gruplarınız ve harcamalarınız olduğu gibi duruyor.'
              : gate.message}
          </Text>
        </View>
        <View style={styles.footer}>
          {updating ? (
            <Button size="lg" onPress={() => void Linking.openURL(APP_STORE_URL).catch(() => {})}>
              App Store’da Aç
            </Button>
          ) : (
            <Button size="lg" loading={checking} onPress={() => void retry()} accessibilityLabel="Tekrar Dene">
              Tekrar Dene
            </Button>
          )}
          <AppVersionLabel />
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, paddingHorizontal: Spacing.five },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.three },
  emoji: { fontSize: 56 },
  title: { fontSize: 24, fontWeight: '700', textAlign: 'center' },
  text: { fontSize: 16, lineHeight: 23, textAlign: 'center' },
  footer: { gap: Spacing.three, paddingBottom: Spacing.four },
});
