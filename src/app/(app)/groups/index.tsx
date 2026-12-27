import { router } from 'expo-router';
import { strings } from '@/i18n';
import { ChevronRight, Users } from '@/lib/icons';
import { useMemo, useState, useCallback, useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CreateGroupModal } from '@/components/modals/create-group-modal';
import { AppBottomBar } from '@/components/app-bottom-bar';
import { GroupsListSkeleton } from '@/components/groups-list-skeleton';
import { DashboardSummary } from '@/components/dashboard/dashboard-summary';
import { JoinGroupModal } from '@/components/modals/join-group-modal';
import { Button } from '@/components/ui/button';
import { PressableCard } from '@/components/ui/card';
import { UpdateBanner } from '@/components/update-banner';
import { APP_TAB_BAR_CONTENT_INSET } from '@/constants/layout';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { reloadGroupsAndExpenses } from '@/services/groups-sync';
import { href } from '@/lib/href';
import { useTheme } from '@/hooks/use-theme';

import { groupsService } from '@/services/groups';
import { useSplitDataStore } from '@/services/split-data';
import { pendingInviteStore } from '@/stores/pending-invite-store';
import type { Group } from '@/types';
import { apiErrorMessage } from '@/utils/api-errors';
import { formatCurrencyTry, getGreeting } from '@/utils/format';
import { looksLikeInviteBlob, parseInviteCode } from '@/utils/invite';
import { notify } from '@/utils/notify';
import { validateGroupName } from '@/utils/validation';

const EMPTY_GROUPS: Group[] = [];

export default function GroupsListScreen() {
  const t = useTheme();
  const { user } = useAuth();
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await reloadGroupsAndExpenses();
    } catch (e) {
      notify.error(strings.common.refreshFailed, apiErrorMessage(e, strings.common.showingSavedData));
    } finally {
      setRefreshing(false);
    }
  }, []);
  // Process a pending invite code stored before login (from universal link flow).
  useEffect(() => {
    const code = pendingInviteStore.get();
    if (!code || !user) return;
    pendingInviteStore.clear();
    groupsService
      .joinByInviteCode(code)
      .then(() => reloadGroupsAndExpenses())
      .then(() => notify.success(strings.groups.joined))
      .catch((e: unknown) => {
        notify.error(strings.groups.joinFailed, apiErrorMessage(e, strings.common.tryAgain));
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | undefined>();
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | undefined>();
  const [joinSubmitting, setJoinSubmitting] = useState(false);

  const allGroups = useSplitDataStore((s) => s.groups);
  const expenses = useSplitDataStore((s) => s.expenses);
  const groupMembers = useSplitDataStore((s) => s.groupMembers);
  const initialSyncDone = useSplitDataStore((s) => s.initialSyncDone);
  const syncFailed = useSplitDataStore((s) => s.syncFailed);
  const listState = initialSyncDone ? 'ready' : syncFailed ? 'failed' : 'loading';

  const groups = useMemo(() => {
    if (!user) return EMPTY_GROUPS;
    const ids = new Set(
      groupMembers.filter((m) => m.userId === user.id && !m.leftAt).map((m) => m.groupId),
    );
    return allGroups.filter((g) => ids.has(g.id));
  }, [user, allGroups, groupMembers]);

  const groupTotals = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of expenses) {
      map[e.groupId] = (map[e.groupId] ?? 0) + e.amount;
    }
    return map;
  }, [expenses]);

  const groupMemberCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const m of groupMembers) {
      if (m.leftAt) continue;
      map[m.groupId] = (map[m.groupId] ?? 0) + 1;
    }
    return map;
  }, [groupMembers]);

  function openCreate() {
    setNewName('');
    setNewDesc('');
    setCreateError(undefined);
    setCreateOpen(true);
  }

  async function submitCreate() {
    if (!user) return;
    const nameErr = validateGroupName(newName);
    if (nameErr) {
      setCreateError(nameErr);
      return;
    }
    setCreateError(undefined);
    setCreateSubmitting(true);
    try {
      await groupsService.create({
        name: newName,
        description: newDesc,
        ownerId: user.id,
      });
      setCreateOpen(false);
    } catch (e) {
      setCreateError(apiErrorMessage(e, strings.groups.createFailed));
    } finally {
      setCreateSubmitting(false);
    }
  }

  function handleChangeJoinCode(value: string) {
    setJoinError(undefined);
    // Auto-extract the code when a full invite message/link is pasted;
    // leave manual keystrokes untouched.
    setJoinCode(looksLikeInviteBlob(value) ? parseInviteCode(value) : value);
  }

  async function submitJoin() {
    if (!user) return;
    setJoinError(undefined);
    setJoinSubmitting(true);
    try {
      await groupsService.joinByInviteCode(parseInviteCode(joinCode));
      setJoinOpen(false);
      setJoinCode('');
    } catch (e) {
      setJoinError(apiErrorMessage(e, strings.groups.joinFailedTryAgain));
    } finally {
      setJoinSubmitting(false);
    }
  }

  const firstName = user?.name.split(' ')[0] ?? '';
  const greeting = getGreeting();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: t.border }]}>
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={[styles.title, { color: t.foreground }]} accessibilityRole="header">
              {strings.groups.home}
            </Text>
            <Text style={[styles.sub, { color: t.mutedForeground }]}>{greeting}, {firstName} 👋</Text>
          </View>
          <View style={styles.headerActions}>
            <Button variant="secondary" size="sm" onPress={() => setJoinOpen(true)} accessibilityLabel={strings.groups.joinGroup}>
              {strings.groups.join}
            </Button>
            <Button size="sm" onPress={openCreate} accessibilityLabel={strings.groups.createGroup}>
              {strings.groups.createShort}
            </Button>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.list, { paddingBottom: APP_TAB_BAR_CONTENT_INSET }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.primary} />}
      >
        <UpdateBanner />
        {listState === 'loading' ? <GroupsListSkeleton /> : null}
        {listState === 'failed' ? (
          <View style={styles.empty} accessibilityLabel={strings.groups.loadFailed}>
            <Text style={[styles.emptyTitle, { color: t.foreground }]}>{strings.groups.loadFailed}</Text>
            <Text style={[styles.emptyBody, { color: t.mutedForeground }]}>
              {strings.groups.loadFailedText}
            </Text>
            <Button onPress={() => void reloadGroupsAndExpenses().catch(() => {})}>{strings.common.retry}</Button>
          </View>
        ) : null}
        {listState === 'ready' && groups.length > 0 && (
          <>
            <DashboardSummary />
            <Text style={[styles.groupsHeader, { color: t.foreground }]}>{strings.groups.title}</Text>
          </>
        )}
        {listState !== 'ready' ? null : groups.length === 0 ? (
          <View style={styles.empty} accessibilityLabel={strings.groups.empty}>
            <Text style={styles.emptyEmoji}>🏖️</Text>
            <Text style={[styles.emptyTitle, { color: t.foreground }]}>{strings.groups.empty}</Text>
            <Text style={[styles.emptyBody, { color: t.mutedForeground }]}>
              {strings.groups.emptyText}
            </Text>
            <View style={styles.emptyActions}>
              <Button onPress={openCreate}>{strings.groups.createGroup}</Button>
              <Button variant="secondary" onPress={() => setJoinOpen(true)}>
                {strings.groups.joinGroup}
              </Button>
            </View>
          </View>
        ) : (
          groups.map((group: Group) => (
            <PressableCard
              key={group.id}
              onPress={() => router.push(href(`/groups/${group.id}`))}
              accessibilityLabel={strings.groups.group(group.name)}
            >
              <View style={styles.cardRow}>
                <View style={styles.cardMain}>
                  <View style={styles.nameRow}>
                    <Text style={[styles.groupName, { color: t.foreground }]}>{group.name}</Text>
                    {user && group.ownerId === user.id ? (
                      <View style={[styles.badge, { backgroundColor: `${t.primary}18` }]}>
                        <Text style={[styles.badgeText, { color: t.primary }]}>{strings.groups.owner}</Text>
                      </View>
                    ) : null}
                  </View>
                  {group.description ? (
                    <Text style={[styles.desc, { color: t.mutedForeground }]} numberOfLines={2}>
                      {group.description}
                    </Text>
                  ) : null}
                  <View style={styles.metaRow}>
                    <View style={styles.metaItem}>
                      <Users size={16} color={t.mutedForeground} />
                      <Text style={[styles.metaText, { color: t.mutedForeground }]}>
                        {strings.common.people(groupMemberCounts[group.id] ?? 0)}
                      </Text>
                    </View>
                    <Text style={[styles.total, { color: t.primary }]}>{formatCurrencyTry(groupTotals[group.id] ?? 0)}</Text>
                  </View>
                </View>
                <ChevronRight size={20} color={t.mutedForeground} />
              </View>
            </PressableCard>
          ))
        )}
      </ScrollView>

      <CreateGroupModal
        visible={createOpen}
        name={newName}
        description={newDesc}
        onChangeName={setNewName}
        onChangeDescription={setNewDesc}
        onClose={() => {
          setCreateOpen(false);
          setCreateError(undefined);
        }}
        onSubmit={submitCreate}
        submitting={createSubmitting}
        error={createError}
      />
      <JoinGroupModal
        visible={joinOpen}
        code={joinCode}
        onChangeCode={handleChangeJoinCode}
        onClose={() => {
          setJoinOpen(false);
          setJoinError(undefined);
        }}
        onSubmit={submitJoin}
        error={joinError}
        submitting={joinSubmitting}
      />
      <AppBottomBar />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.five,
    paddingVertical: Spacing.four,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.three,
  },
  headerText: { flex: 1 },
  title: { fontSize: 22, fontWeight: '700' },
  sub: { fontSize: 14, marginTop: Spacing.one },
  headerActions: { flexDirection: 'row', gap: Spacing.two, flexShrink: 0 },
  list: {
    paddingHorizontal: Spacing.five,
    paddingTop: Spacing.five,
    gap: Spacing.four,
  },
  groupsHeader: {
    fontSize: 20,
    fontWeight: '700',
    marginTop: Spacing.two,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  cardMain: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  groupName: { fontSize: 18, fontWeight: '600' },
  badge: { paddingHorizontal: Spacing.two, paddingVertical: 2, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '600' },
  desc: { fontSize: 14, marginTop: Spacing.two, marginBottom: Spacing.three },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  metaText: { fontSize: 14 },
  total: { fontSize: 15, fontWeight: '700' },
  empty: {
    alignItems: 'center',
    paddingVertical: Spacing.seven,
    paddingHorizontal: Spacing.four,
    gap: Spacing.four,
  },
  emptyEmoji: { fontSize: 56 },
  emptyTitle: { fontSize: 20, fontWeight: '700' },
  emptyBody: { textAlign: 'center', fontSize: 15, lineHeight: 22 },
  emptyActions: { flexDirection: 'row', gap: Spacing.three, marginTop: Spacing.four, flexWrap: 'wrap', justifyContent: 'center' },
});
