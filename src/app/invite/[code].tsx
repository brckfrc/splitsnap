/**
 * Universal-link deep link handler.
 *
 * Opened when the user taps:
 *   https://splitsnap.borak.dev/invite/<CODE>
 *
 * • Authenticated  → join group immediately → navigate to groups list.
 * • Unauthenticated → persist code in MMKV → redirect to /login.
 *   After login, groups/index.tsx picks up the pending code and joins.
 */

import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';


import { strings } from '@/i18n';
import { href } from '@/lib/href';
import { useAuth } from '@/contexts/auth-context';
import { useTheme } from '@/hooks/use-theme';
import { groupsService } from '@/services/groups';
import { reloadGroupsAndExpenses } from '@/services/groups-sync';
import { pendingInviteStore } from '@/stores/pending-invite-store';
import { apiErrorMessage } from '@/utils/api-errors';
import { notify } from '@/utils/notify';

export default function InviteDeepLinkScreen() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { user, initializing } = useAuth();
  const t = useTheme();
  const handled = useRef(false);

  useEffect(() => {
    if (initializing || handled.current) return;
    if (!code) {
      router.replace(href('/'));
      return;
    }

    const inviteCode = Array.isArray(code) ? code[0] : code;

    if (!user) {
      // Not logged in — save code, go to login.
      pendingInviteStore.set(inviteCode);
      router.replace(href('/login'));
      return;
    }

    // Logged in — join immediately.
    handled.current = true;
    groupsService
      .joinByInviteCode(inviteCode)
      .then(() => reloadGroupsAndExpenses())
      .then(() => {
        notify.success(strings.groups.joined);
        router.replace(href('/(app)/groups'));
      })
      .catch((e: unknown) => {
        notify.error(strings.groups.joinFailed, apiErrorMessage(e, strings.common.tryAgain));
        router.replace(href('/(app)/groups'));
      });
  }, [initializing, user, code]);

  return (
    <View style={[styles.center, { backgroundColor: t.background }]}>
      <ActivityIndicator size="large" color={t.primary} />
      <Text style={[styles.label, { color: t.mutedForeground }]}>{strings.groups.joining}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  label: { fontSize: 15 },
});
