import { strings } from '@/i18n';
import { ArrowLeft, ArrowUpDown, ArrowUpRight, Receipt, TrendingUp, UserPlus } from '@/lib/icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, useCallback, useMemo, useRef } from 'react';
import { Pressable, ScrollView, Share, StyleSheet, Text, View, RefreshControl, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card, PressableCard } from '@/components/ui/card';
import { APP_TAB_BAR_CONTENT_INSET } from '@/constants/layout';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useGroupAggregates } from '@/hooks/use-group-aggregates';
import { useTheme } from '@/hooks/use-theme';
import { href } from '@/lib/href';
import { splitData } from '@/services/split-data';
import { expenseSortStore } from '@/stores/expense-sort-store';
import { apiErrorMessage } from '@/utils/api-errors';
import { sortExpenses, type ExpenseSortKey } from '@/utils/expense';
import { formatCurrencyTry, formatShortDate } from '@/utils/format';
import { userNetBalance } from '@/utils/settlement';
import { goBackOr } from '@/utils/navigation';
import { notify } from '@/utils/notify';

const AVATAR_PALETTE = [
  { bg: '#F4B8C1', text: '#7A2E38' },
  { bg: '#F9C9A0', text: '#7A3D0A' },
  { bg: '#F5E4A0', text: '#6B5100' },
  { bg: '#A8E6CF', text: '#1A5C42' },
  { bg: '#A8D8F0', text: '#1A4A6B' },
  { bg: '#C8B8F0', text: '#3D2475' },
  { bg: '#F0C4B0', text: '#6B2E18' },
  { bg: '#B8DFC8', text: '#1E4D35' },
  { bg: '#B0CCF0', text: '#1A3A6B' },
  { bg: '#F0B8D8', text: '#6B1A45' },
] as const;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function avatarPalette(userId: string): { bg: string; text: string } {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = ((hash << 5) - hash) + userId.charCodeAt(i);
    hash |= 0;
  }
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

export default function GroupDetailScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const t = useTheme();
  const { user } = useAuth();
  const gid = typeof groupId === 'string' ? groupId : groupId?.[0] ?? '';

  const { group, members, expenses, settlements } = useGroupAggregates(gid);

  // Newest added first by default, so what was just typed in is on top; the
  // receipt-date ledger order is one tap away. The choice is kept per device.
  const [sortKey, setSortKey] = useState<ExpenseSortKey>(() => expenseSortStore.get());
  const toggleSortKey = useCallback(() => {
    setSortKey((k) => {
      const next: ExpenseSortKey = k === 'spent' ? 'entered' : 'spent';
      expenseSortStore.set(next);
      return next;
    });
  }, []);
  const sortedExpenses = useMemo(() => sortExpenses(expenses, sortKey), [expenses, sortKey]);

  const getPayerDisplay = useCallback((expenseId: string) => {
    const payers = splitData.getPayers(expenseId);
    if (payers.length === 0) return '—';
    if (payers.length === 1) {
      return payers[0].user?.name ?? '—';
    }
    const sorted = [...payers].sort((a, b) => b.amount - a.amount);
    const mainPayerName = sorted[0].user?.name ?? '—';
    return strings.group.payerAndOthers(mainPayerName, payers.length - 1);
  }, []);

  const scrollRef = useRef<ScrollViewInstance>(null);
  const [isMembersExpanded, setIsMembersExpanded] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await splitData.loadExpensesForGroup(gid);
    } catch (e) {
      notify.error(strings.common.refreshFailed, apiErrorMessage(e, strings.common.showingSavedData));
    } finally {
      setRefreshing(false);
    }
  }, [gid]);

  if (!group) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: t.background }]}>
        <Text style={{ color: t.mutedForeground }}>{strings.groups.notFound}</Text>
        <Button variant="secondary" onPress={() => goBackOr(router, '/groups')} style={{ marginTop: Spacing.four }}>
          {strings.common.back}
        </Button>
      </SafeAreaView>
    );
  }

  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const balance =
    user
      ? userNetBalance(
          user.id,
          expenses,
          settlements,
          (eid) => splitData.getShares(eid),
          (eid) => splitData.getPayers(eid),
        )
      : 0;

  const inviteCode = group.inviteCode;
  const groupName = group.name;

  // Any active member can invite. This was owner-only before, but that was never
  // a real restriction: every participant can read `invite_code` through RLS and
  // already has it in the local store, and `join_group_by_invite` accepts a valid
  // code from any authenticated user. Restricting it would have to be enforced
  // server-side to mean anything, and in practice whoever is standing next to the
  // new person should be able to add them.
  const canInvite = Boolean(
    inviteCode && user && members.some((m) => m.userId === user.id && !m.leftAt),
  );

  async function shareInviteCode() {
    if (!inviteCode) return;
    const code = inviteCode.toUpperCase();
    const url = `https://splitsnap.borak.dev/invite/${code}`;
    const inviter = user?.name?.trim();
    try {
      // Only `message` — passing `url` as well makes iOS hand the share sheet two
      // separate items, and single-text-field targets (WhatsApp, Notes) append the
      // URL a second time. Plain-text URLs still get linkified and previewed.
      await Share.share({
        message: strings.group.invite(inviter, groupName, url, code),
      });
    } catch {
      /* kullanıcı iptal */
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top']}>
      <View style={[styles.header, { borderBottomColor: t.border }]}>
        <View style={styles.headerTop}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={strings.common.back}
            onPress={() => goBackOr(router, '/groups')}
            style={styles.backBtn}
          >
            <ArrowLeft size={22} color={t.foreground} />
          </Pressable>
          <View style={styles.headerTitleRow}>
            <Text
              style={[
                styles.headerTitleText,
                canInvite ? styles.headerTitleTextBesideShare : null,
              ]}
              selectable={canInvite}
              accessibilityLabel={
                canInvite ? strings.group.withInviteCode(group.name, inviteCode) : undefined
              }
            >
              <Text style={[styles.title, { color: t.foreground }]} accessibilityRole="header" numberOfLines={1}>
                {group.name}
              </Text>
              {canInvite && inviteCode ? (
                <>
                  {'\n'}
                  <Text style={[styles.inviteHint, { color: t.mutedForeground }]}>#{inviteCode.toUpperCase()}</Text>
                </>
              ) : null}
              {group.description ? (
                <>
                  {'\n'}
                  <Text style={[styles.sub, { color: t.mutedForeground }]}>{group.description}</Text>
                </>
              ) : null}
            </Text>
            {canInvite ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={strings.group.shareInvite}
                onPress={() => void shareInviteCode()}
                style={({ pressed }) => [
                  styles.inviteIconBtn,
                  { backgroundColor: pressed ? `${t.primary}22` : 'transparent' },
                ]}
              >
                <UserPlus size={22} color={t.primary} />
              </Pressable>
            ) : null}
          </View>
        </View>

        <View style={styles.statsRow}>
          <PressableCard
            style={[styles.statCard, { borderColor: `${t.primary}33`, backgroundColor: `${t.primary}0D` }]}
            onPress={() => scrollRef.current?.scrollToEnd({ animated: true })}
            accessibilityLabel={strings.group.goToExpenses}
          >
            <View style={styles.statLabelRow}>
              <Receipt size={16} color={t.mutedForeground} />
              <Text style={[styles.statLabel, { color: t.mutedForeground }]}>{strings.group.totalSpent}</Text>
            </View>
            <Text style={[styles.statValue, { color: t.primary }]}>{formatCurrencyTry(total)}</Text>
          </PressableCard>
          <PressableCard
            style={[
              styles.statCard,
              balance > 0 && { borderColor: `${t.positive}44`, backgroundColor: t.positiveMuted },
              balance < 0 && { borderColor: `${t.destructive}44`, backgroundColor: `${t.destructive}14` },
            ]}
            onPress={() => router.push(href(`/groups/${gid}/settlement`))}
            accessibilityLabel={strings.group.goToSettlement}
          >
            <View style={styles.statLabelRow}>
              <TrendingUp size={16} color={t.mutedForeground} />
              <Text style={[styles.statLabel, { color: t.mutedForeground }]}>{strings.group.yourStatus}</Text>
            </View>
            <Text
              style={[
                styles.statValue,
                { color: balance > 0 ? t.positive : balance < 0 ? t.destructive : t.foreground },
              ]}
            >
              {formatCurrencyTry(balance)}
            </Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={[styles.statHint, { color: t.mutedForeground }]}>
                {balance > 0.01 ? strings.group.youAreOwed : balance < -0.01 ? strings.group.youOwe : strings.group.even}
              </Text>
              <ArrowUpRight size={14} color={t.mutedForeground} style={{ opacity: 0.6 }} />
            </View>
          </PressableCard>
        </View>

        <View style={styles.actions}>
          <View style={styles.actionCell}>
            <Button
              style={styles.actionButtonFill}
              onPress={() => router.push(href(`/groups/${gid}/add-expense`))}
              accessibilityLabel={strings.group.newExpense}
            >
              {strings.group.addExpense}
            </Button>
          </View>
        </View>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.body, { paddingBottom: APP_TAB_BAR_CONTENT_INSET }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.primary} />}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.sectionTitle, { color: t.foreground }]}>{strings.group.members}</Text>
        <Card style={{ gap: Spacing.three }}>
          {(() => {
            const displayed = isMembersExpanded ? members : members.slice(0, 3);
            return displayed.map((m) => {
              const isAdmin = m.role === 'admin' || m.userId === group.ownerId;
              const left = Boolean(m.leftAt);
              const isMe = user?.id === m.userId;
              const initials = getInitials(m.user.name);
              const { bg, text: avatarText } = avatarPalette(m.userId);
              return (
              <View
                key={m.userId}
                style={[
                  styles.memberRow,
                  left && { opacity: 0.55 },
                  isMe && {
                    backgroundColor: t.background === '#000000' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)',
                    borderRadius: 8,
                    paddingHorizontal: Spacing.three,
                    paddingVertical: Spacing.two,
                    marginHorizontal: -Spacing.three,
                  },
                ]}
              >
                <View style={[styles.avatar, { backgroundColor: bg }]}>
                  <Text style={{ fontSize: 13, fontWeight: '700', color: avatarText, letterSpacing: 0.5 }}>
                    {initials}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.memberName, { color: t.foreground }]}>
                    {m.user.name} {isMe && <Text style={{ color: t.mutedForeground, fontWeight: '400' }}>{strings.common.you}</Text>}
                  </Text>
                  <View style={styles.memberMeta}>
                    {isAdmin ? (
                      <Text style={[styles.badge, { color: t.primary, borderColor: `${t.primary}55` }]}>{strings.group.admin}</Text>
                    ) : null}
                    {left ? (
                      <Text style={[styles.badge, { color: t.mutedForeground, borderColor: t.border }]}>{strings.group.left}</Text>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          });
          })()}
          {members.length > 3 && (
            <Pressable
              onPress={() => setIsMembersExpanded(!isMembersExpanded)}
              style={{ paddingTop: Spacing.two, alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.border, marginTop: Spacing.one }}
            >
              <Text style={{ color: t.primary, fontWeight: '600' }}>
                {isMembersExpanded ? strings.group.showLess : strings.group.showAllMembers(members.length - 3)}
              </Text>
            </Pressable>
          )}
        </Card>

        <View style={[styles.expensesHeader, { marginTop: Spacing.five }]}>
          <Text style={[styles.sectionTitle, { color: t.foreground }]}>{strings.group.expenses}</Text>
          {expenses.length > 1 ? (
            <Pressable
              onPress={toggleSortKey}
              hitSlop={8}
              style={styles.sortBtn}
              accessibilityRole="button"
              accessibilityLabel={
                sortKey === 'spent'
                  ? strings.group.sortedBySpent
                  : strings.group.sortedByAdded
              }
            >
              <ArrowUpDown size={14} color={t.mutedForeground} />
              <Text style={[styles.sortLabel, { color: t.mutedForeground }]}>
                {sortKey === 'spent' ? strings.group.spentDate : strings.group.addedDate}
              </Text>
            </Pressable>
          ) : null}
        </View>
        {expenses.length === 0 ? (
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: Spacing.seven, gap: Spacing.four }}>
            <Text style={{ fontSize: 48 }}>🧾</Text>
            <Text style={{ color: t.mutedForeground, textAlign: 'center', fontSize: 16 }}>{strings.group.noExpenses}</Text>
            <Button
              onPress={() => router.push(href(`/groups/${gid}/add-expense`))}
            >
              {strings.group.addFirstExpense}
            </Button>
          </View>
        ) : (
          <View style={{ gap: Spacing.three }}>
            {sortedExpenses.map((e) => (
              <Pressable
                key={e.id}
                onPress={() => router.push(href(`/groups/${gid}/expenses/${e.id}/edit`))}
                accessibilityRole="button"
                accessibilityLabel={strings.group.expense(e.title)}
              >
                <Card>
                  <View style={styles.expRow}>
                    <View style={[styles.iconContainer, { backgroundColor: t.inputBackground }]}>
                      <Text style={{ fontSize: 24 }}>{e.icon || '📝'}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.expTitle, { color: t.foreground }]}>{e.title}</Text>
                      <Text style={[styles.expMeta, { color: t.mutedForeground }]}>
                        {sortKey === 'entered'
                          ? strings.group.added(formatShortDate(e.createdAt ?? e.date))
                          : formatShortDate(e.date)}{' '}
                        · {getPayerDisplay(e.id)}
                      </Text>
                    </View>
                    <Text style={[styles.expAmount, { color: t.primary }]}>{formatCurrencyTry(e.amount)}</Text>
                  </View>
                </Card>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.five },
  header: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: Spacing.five,
    paddingBottom: Spacing.four,
    gap: Spacing.four,
  },
  headerTop: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.one },
  backBtn: { padding: Spacing.two, marginLeft: -Spacing.two, marginTop: 2 },
  headerTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    minWidth: 0,
    gap: 0,
  },
  headerTitleText: {
    flex: 1,
    minWidth: 0,
    textAlign: 'left',
  },
  headerTitleTextBesideShare: { marginRight: Spacing.two },
  inviteIconBtn: {
    padding: Spacing.two,
    marginTop: 2,
    marginLeft: 'auto',
    marginRight: -Spacing.two,
    borderRadius: 10,
    alignSelf: 'flex-start',
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    includeFontPadding: false,
    marginLeft: -2,
  },
  inviteHint: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 1.5,
    marginTop: 4,
    includeFontPadding: false,
  },
  sub: { fontSize: 14, marginTop: Spacing.one, includeFontPadding: false },
  statsRow: { flexDirection: 'row', gap: Spacing.three, alignSelf: 'stretch' },
  statCard: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0, padding: Spacing.three },
  statLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: Spacing.one },
  statLabel: { fontSize: 13 },
  statValue: { fontSize: 18, fontWeight: '700' },
  statHint: { fontSize: 11, marginTop: 2 },
  actions: { flexDirection: 'row', gap: Spacing.three, alignSelf: 'stretch' },
  actionCell: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  actionButtonFill: { alignSelf: 'stretch', width: '100%' },
  body: { paddingHorizontal: Spacing.five, paddingTop: Spacing.five, gap: Spacing.three },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: Spacing.two },
  expensesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: Spacing.two,
  },
  sortLabel: { fontSize: 12, fontWeight: '600' },
  memberRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberName: { fontSize: 16, fontWeight: '500' },
  iconContainer: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  expRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  expTitle: { fontSize: 16, fontWeight: '600' },
  expMeta: { fontSize: 13, marginTop: 4 },
  expAmount: { fontSize: 16, fontWeight: '700' },
  memberMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: 4 },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    paddingHorizontal: Spacing.two,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
