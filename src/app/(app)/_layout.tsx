import { Redirect, Stack } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAuth } from '@/contexts/auth-context';
import { href } from '@/lib/href';
import { pendingRecoveryStore } from '@/stores/pending-recovery-store';

export default function AppShellLayout() {
  const { user, initializing } = useAuth();

  if (initializing) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" accessibilityLabel="Yükleniyor" />
      </View>
    );
  }

  if (!user) {
    return <Redirect href={href('/login')} />;
  }

  // Signed in through a reset link or code but no new password yet.
  if (pendingRecoveryStore.isPendingFor(user.id)) {
    return <Redirect href={href('/reset-password')} />;
  }

  return (
    <View style={styles.root}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="groups/index" options={{ animation: 'none' }} />
        <Stack.Screen name="profile" options={{ animation: 'none' }} />
      </Stack>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
