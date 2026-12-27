import { Redirect, Stack, useSegments } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useAuth } from '@/contexts/auth-context';
import { strings } from '@/i18n';
import { href } from '@/lib/href';
import { pendingRecoveryStore } from '@/stores/pending-recovery-store';
import { shouldShowOnboarding } from '@/utils/onboarding';

export default function AppShellLayout() {
  const { user, initializing } = useAuth();
  const segments = useSegments();

  if (initializing) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" accessibilityLabel={strings.common.loading} />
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

  // First-time accounts created after the 1.4.0 cutoff go through the wizard
  // until user_metadata.onboarding_completed_at is recorded.
  const onOnboarding = segments[segments.length - 1] === 'onboarding';
  const needsOnboarding = shouldShowOnboarding(user);
  if (needsOnboarding && !onOnboarding) {
    return <Redirect href={href('/onboarding')} />;
  }
  if (!needsOnboarding && onOnboarding) {
    return <Redirect href={href('/groups')} />;
  }

  return (
    <View style={styles.root}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="groups/index" options={{ animation: 'none' }} />
        <Stack.Screen name="profile" options={{ animation: 'none' }} />
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
      </Stack>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
