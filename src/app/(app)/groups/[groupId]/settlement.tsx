import { router, useLocalSearchParams } from 'expo-router';
import { strings } from '@/i18n';
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronRight, Trash2 } from '@/lib/icons';
import { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ExpenseLedgerSheet, type LedgerEntry } from '@/components/settlement/expense-ledger-sheet';
import { PaymentAmountSheet, type SuggestedPayment } from '@/components/settlement/payment-amount-sheet';
import { APP_TAB_BAR_CONTENT_INSET } from '@/constants/layout';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useGroupAggregates } from '@/hooks/use-group-aggregates';
import { useTheme } from '@/hooks/use-theme';
import { splitData } from '@/services/split-data';
import { apiErrorMessage } from '@/utils/api-errors';
import { formatCurrencyTry, formatShortDate } from '@/utils/format';
import { calculateBalances, calculateSettlements } from '@/utils/settlement';
import { MONEY_EPSILON } from '@/utils/validation';
import { goBackOr } from '@/utils/navigation';
import { notify } from '@/utils/notify';

export default function SettlementScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const gid = typeof groupId === 'string' ? groupId : groupId?.[0] ?? '';
  const t = useTheme();

  const [refreshing, setRefreshing] = useState(false);
  /** Suggestion row currently being recorded, so only that button spins. */
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  /** A ref, not state: it has to flip synchronously inside the tap handler. */
  const dialogOpen = useRef(false);
  /** Suggestion open in the "Farklı tutar" sheet. */
  const [customPayment, setCustomPayment] = useState<SuggestedPayment | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [ledgerOpen, setLedgerOpen] = useState(true);
  const [detailId, setDetailId] = useState<string | null>(null);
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
  const { user } = useAuth();

  const { group, members, expenses, settlements: pastSettlements } = useGroupAggregates(gid);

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

  const balances = calculateBalances(
    members,
    expenses,
    pastSettlements,
    (eid) => splitData.getShares(eid),
    (eid) => splitData.getPayers(eid),
  );
  const settlements = calculateSettlements(members, balances);
  const total = expenses.reduce((s, e) => s + e.amount, 0);
  const myBalance = user ? balances[user.id] ?? 0 : 0;

  const myLedger: LedgerEntry[] = user
    ? expenses
        .map((e) => {
          const paid = splitData.getPayers(e.id).find((p) => p.userId === user.id)?.amount ?? 0;
          const myShare = splitData.getShares(e.id).find((s) => s.userId === user.id)?.amount ?? 0;
          if (paid === 0 && myShare === 0) return null;
          return { id: e.id, title: e.title, icon: e.icon as string | null, date: e.date, amount: e.amount, paid, myShare, net: paid - myShare };
        })
        .filter((e): e is NonNullable<typeof e> => e !== null)
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    : [];

  const detailEntry = myLedger.find((e) => e.id === detailId) ?? null;
  const nameFor = (userId: string) =>
    members.find((m) => m.userId === userId)?.user.name ?? strings.common.unknownPerson;

  /**
   * The breakdown has to account for settlements too, otherwise its total is a
   * different number than the net balance shown at the top of the screen and
   * nothing on the screen names the difference.
   *
   * `net` is deliberately the same expression `calculateBalances` uses (credit for
   * paying, debit for being paid) rather than a simpler in/out flag, so the rows
   * add up to the headline figure by construction. It matters for the one case the
   * flag would get wrong: `settlements` has no `from_user_id <> to_user_id`
   * constraint, and a row pointing at yourself nets to zero in the balance.
   */
  const mySettlementLedger = user
    ? pastSettlements
        .filter((s) => s.fromUserId === user.id || s.toUserId === user.id)
        .map((s) => {
          const outgoing = s.fromUserId === user.id;
          // The joined profile, not nameFor(): the counterpart may have left the
          // group, and a past payment still has to read as a payment to someone.
          const other = outgoing
            ? s.toUser?.name ?? nameFor(s.toUserId)
            : s.fromUser?.name ?? nameFor(s.fromUserId);
          return {
            id: s.id,
            title: outgoing ? strings.settlement.youPaid(other) : strings.settlement.paidYou(other),
            date: s.createdAt,
            amount: s.amount,
            net:
              (s.fromUserId === user.id ? s.amount : 0) -
              (s.toUserId === user.id ? s.amount : 0),
          };
        })
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    : [];

  const expenseNet = myLedger.reduce((acc, e) => acc + e.net, 0);
  const settlementNet = mySettlementLedger.reduce((acc, s) => acc + s.net, 0);
  const showBreakdown = !!user && (myLedger.length > 0 || mySettlementLedger.length > 0);

  // Anything under half a kuruş formats as 0,00, so it must not be shown with a
  // sign or a debt colour just because of accumulated float drift.
  const roundToZero = (value: number) => (Math.abs(value) < 0.005 ? 0 : value);
  const signed = (value: number) => {
    const v = roundToZero(value);
    return `${v > 0 ? '+' : ''}${formatCurrencyTry(v)}`;
  };
  const netColor = (value: number) => {
    const v = roundToZero(value);
    return v > 0 ? t.positive : v < 0 ? t.destructive : t.mutedForeground;
  };

  async function save(key: string, fromUserId: string, toUserId: string, amount: number) {
    setPendingKey(key);
    try {
      const { refreshed } = await splitData.addSettlement({ groupId: gid, fromUserId, toUserId, amount });
      if (refreshed) notify.success(strings.settlement.saved);
      else notify.info(strings.settlement.saved, strings.common.listNotRefreshed);
    } catch (error) {
      notify.error(strings.settlement.notSaved, apiErrorMessage(error, strings.common.tryAgain));
    } finally {
      setPendingKey(null);
      dialogOpen.current = false;
    }
  }

  /**
   * Re-derives the suggestion from fresh data after the user confirms.
   *
   * A rendered suggestion can be minutes old, and suggestions are recomputed from
   * net balances, so acting on a stale one records more than the payer actually
   * owes. That flips them into credit and makes every number on the screen look
   * wrong for a reason the screen never explains. Overpaying is still allowed —
   * people do settle up generously — it just has to be a choice.
   */
  async function confirmSettle(
    key: string,
    fromUserId: string,
    toUserId: string,
    shownAmount: number,
    /** Typed in the "Farklı tutar" sheet: less than the debt is what it is for. */
    typedAmount?: number,
  ) {
    const amount = typedAmount ?? shownAmount;
    setPendingKey(key);
    try {
      await splitData.loadExpensesForGroup(gid);
    } catch {
      // Offline: better to record against slightly old data than to block the payment.
    }
    setPendingKey(null);

    const freshMembers = splitData.getMembers(gid);
    const freshBalances = calculateBalances(
      freshMembers,
      splitData.getExpenses(gid),
      splitData.getSettlements(gid),
      (eid) => splitData.getShares(eid),
      (eid) => splitData.getPayers(eid),
    );
    const fresh = calculateSettlements(freshMembers, freshBalances).find(
      (s) => s.from.id === fromUserId && s.to.id === toUserId,
    );

    if (!fresh) {
      Alert.alert(
        strings.settlement.closedTitle,
        strings.settlement.closedText(nameFor(fromUserId), nameFor(toUserId)),
        [
          { text: strings.common.dismiss, style: 'cancel', onPress: () => { dialogOpen.current = false; } },
          {
            text: strings.settlement.saveAnyway,
            style: 'destructive',
            onPress: () => void save(key, fromUserId, toUserId, amount),
          },
        ],
        { onDismiss: () => { dialogOpen.current = false; } },
      );
      return;
    }

    if (typedAmount !== undefined && typedAmount > fresh.amount + MONEY_EPSILON) {
      Alert.alert(
        strings.settlement.tooMuchTitle,
        strings.settlement.tooMuchText(
          formatCurrencyTry(fresh.amount),
          formatCurrencyTry(typedAmount),
          formatCurrencyTry(typedAmount - fresh.amount),
        ),
        [
          { text: strings.common.dismiss, style: 'cancel', onPress: () => { dialogOpen.current = false; } },
          {
            text: strings.settlement.saveAmount(formatCurrencyTry(fresh.amount)),
            onPress: () => void save(key, fromUserId, toUserId, fresh.amount),
          },
          {
            text: strings.settlement.saveAmountAnyway(formatCurrencyTry(typedAmount)),
            onPress: () => void save(key, fromUserId, toUserId, typedAmount),
          },
        ],
        { onDismiss: () => { dialogOpen.current = false; } },
      );
      return;
    }

    if (typedAmount === undefined && Math.abs(fresh.amount - shownAmount) > MONEY_EPSILON) {
      Alert.alert(
        strings.settlement.changedTitle,
        strings.settlement.changedText(formatCurrencyTry(shownAmount), formatCurrencyTry(fresh.amount)),
        [
          { text: strings.common.dismiss, style: 'cancel', onPress: () => { dialogOpen.current = false; } },
          {
            text: strings.settlement.saveAmount(formatCurrencyTry(fresh.amount)),
            onPress: () => void save(key, fromUserId, toUserId, fresh.amount),
          },
          {
            text: strings.settlement.saveAmountAnyway(formatCurrencyTry(shownAmount)),
            onPress: () => void save(key, fromUserId, toUserId, shownAmount),
          },
        ],
        { onDismiss: () => { dialogOpen.current = false; } },
      );
      return;
    }

    await save(key, fromUserId, toUserId, amount);
  }

  function handleCustomAmount(payment: SuggestedPayment, amount: number) {
    setCustomPayment(null);
    if (dialogOpen.current) return;
    dialogOpen.current = true;
    void confirmSettle(payment.key, payment.fromUserId, payment.toUserId, payment.amount, amount);
  }

  async function removePayment(id: string) {
    setDeletingId(id);
    try {
      const { refreshed } = await splitData.deleteSettlement(id, gid);
      if (refreshed) notify.success(strings.settlement.deleted);
      else notify.info(strings.settlement.deleted, strings.common.listNotRefreshed);
    } catch (error) {
      notify.error(strings.settlement.notDeleted, apiErrorMessage(error, strings.common.tryAgain));
    } finally {
      setDeletingId(null);
    }
  }

  function confirmRemovePayment(id: string, from: string, to: string, amount: number) {
    Alert.alert(
      strings.settlement.deletePayment,
      strings.settlement.deleteText(from, to, formatCurrencyTry(amount)),
      [
        { text: strings.common.dismiss, style: 'cancel' },
        { text: strings.common.delete, style: 'destructive', onPress: () => void removePayment(id) },
      ],
    );
  }

  function handleSettle(key: string, fromUserId: string, toUserId: string, amount: number) {
    // Set before the Alert opens, not after it is confirmed, so repeated taps
    // can't stack confirmation dialogs on top of each other.
    if (dialogOpen.current) return;
    dialogOpen.current = true;

    Alert.alert(
      strings.settlement.confirmTitle,
      strings.settlement.confirmText(formatCurrencyTry(amount)),
      [
        { text: strings.common.cancel, style: 'cancel', onPress: () => { dialogOpen.current = false; } },
        { text: strings.common.save, onPress: () => void confirmSettle(key, fromUserId, toUserId, amount) },
      ],
      { onDismiss: () => { dialogOpen.current = false; } },
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top']}>
      <View style={[styles.topBar, { borderBottomColor: t.border }]}>
        <Pressable accessibilityLabel={strings.common.back} accessibilityRole="button" onPress={() => goBackOr(router, `/groups/${gid}`)} style={styles.iconBtn}>
          <ArrowLeft size={22} color={t.foreground} />
        </Pressable>
        <Text style={[styles.topTitle, { color: t.foreground }]} accessibilityRole="header">
          {strings.settlement.title}
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={[styles.body, { paddingBottom: APP_TAB_BAR_CONTENT_INSET + Spacing.five }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={t.primary} />}
      >
        <Text style={[styles.muted, { color: t.mutedForeground }]}>{group.name}</Text>
        <Text style={[styles.big, { color: t.foreground }]}>{strings.settlement.total(formatCurrencyTry(total))}</Text>

        {user ? (
          <Card style={{ marginTop: Spacing.four }}>
            <Text style={[styles.cardTitle, { color: t.mutedForeground }]}>{strings.settlement.yourNetBalance}</Text>
            <Text
              style={[
                styles.balance,
                {
                  color:
                    roundToZero(myBalance) > 0
                      ? t.positive
                      : roundToZero(myBalance) < 0
                        ? t.destructive
                        : t.foreground,
                },
              ]}
            >
              {formatCurrencyTry(roundToZero(myBalance))}
            </Text>
          </Card>
        ) : null}

        <Text style={[styles.section, { color: t.foreground }]}>{strings.settlement.memberBalances}</Text>
        <Card style={{ gap: Spacing.two }}>
          {members.map((m) => (
            <View key={m.userId} style={styles.row}>
              <Text style={{ color: t.foreground, flex: 1, fontWeight: '600' }}>{m.user.name}</Text>
              <Text style={{ fontWeight: '700', color: netColor(balances[m.userId] ?? 0) }}>
                {formatCurrencyTry(roundToZero(balances[m.userId] ?? 0))}
              </Text>
            </View>
          ))}
        </Card>

        <Text style={[styles.section, { color: t.foreground }]}>{strings.settlement.suggested}</Text>
        {settlements.length === 0 ? (
          <Text style={{ color: t.mutedForeground }}>{strings.settlement.allEven}</Text>
        ) : (
          <View style={{ gap: Spacing.three }}>
            <Text style={{ color: t.mutedForeground, fontSize: 13, lineHeight: 18 }}>
              {strings.settlement.suggestedText}
            </Text>
            {settlements.map((s, idx) => {
              const key = `${s.from.id}-${s.to.id}-${idx}`;
              return (
              <Card key={key}>
                <View style={styles.settleRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.foreground, fontWeight: '700' }}>{s.from.name}</Text>
                    <View style={styles.arrowRow}>
                      <ArrowRight size={16} color={t.mutedForeground} />
                      <Text style={{ color: t.mutedForeground }}>{s.to.name}</Text>
                    </View>
                  </View>
                  <Text style={{ color: t.primary, fontWeight: '800', fontSize: 16 }}>
                    {formatCurrencyTry(s.amount)}
                  </Text>
                  {(user?.id === s.from.id || user?.id === s.to.id) && (
                    <Button
                      size="sm"
                      disabled={pendingKey !== null && pendingKey !== key}
                      loading={pendingKey === key}
                      onPress={() => handleSettle(key, s.from.id, s.to.id, s.amount)}
                      variant="secondary"
                    >
                      {user?.id === s.from.id ? strings.settlement.pay : strings.settlement.received}
                    </Button>
                  )}
                </View>
                {(user?.id === s.from.id || user?.id === s.to.id) && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={strings.settlement.otherAmountFor(s.from.name)}
                    disabled={pendingKey !== null}
                    hitSlop={8}
                    style={styles.customAmount}
                    onPress={() =>
                      setCustomPayment({
                        key,
                        fromUserId: s.from.id,
                        toUserId: s.to.id,
                        fromName: s.from.name,
                        toName: s.to.name,
                        amount: s.amount,
                      })
                    }
                  >
                    <Text style={{ color: t.mutedForeground, fontSize: 13, fontWeight: '600' }}>{strings.settlement.otherAmount}</Text>
                  </Pressable>
                )}
              </Card>
              );
            })}
          </View>
        )}

        <Text style={[styles.section, { color: t.foreground, marginTop: Spacing.six }]}>{strings.settlement.past}</Text>
        {pastSettlements.length === 0 ? (
          <Text style={{ color: t.mutedForeground }}>{strings.settlement.noPast}</Text>
        ) : (
          <View style={{ gap: Spacing.three }}>
            {pastSettlements.map((s) => (
              <Card key={s.id}>
                <View style={styles.settleRow}>
                  <View style={[styles.iconContainer, { backgroundColor: t.positiveMuted }]}>
                    <Check size={20} color={t.positive} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: t.foreground, fontWeight: '600' }}>
                      {s.fromUser?.name} <Text style={{ color: t.mutedForeground, fontWeight: '400' }}>{strings.settlement.paidTo}</Text> {s.toUser?.name}
                    </Text>
                    <Text style={{ color: t.mutedForeground, fontSize: 12, marginTop: 2 }}>
                      {formatShortDate(s.createdAt)}
                    </Text>
                  </View>
                  <Text style={{ color: t.foreground, fontWeight: '700', fontSize: 15 }}>
                    {formatCurrencyTry(s.amount)}
                  </Text>
                  {user?.id === s.fromUserId || user?.id === s.toUserId ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={strings.settlement.deletePayment}
                      accessibilityState={{ disabled: deletingId !== null, busy: deletingId === s.id }}
                      disabled={deletingId !== null}
                      hitSlop={10}
                      onPress={() =>
                        confirmRemovePayment(
                          s.id,
                          s.fromUser?.name ?? nameFor(s.fromUserId),
                          s.toUser?.name ?? nameFor(s.toUserId),
                          s.amount,
                        )
                      }
                    >
                      {deletingId === s.id ? (
                        <ActivityIndicator size="small" color={t.mutedForeground} />
                      ) : (
                        <Trash2 size={18} color={t.mutedForeground} />
                      )}
                    </Pressable>
                  ) : null}
                </View>
              </Card>
            ))}
          </View>
        )}

        {showBreakdown && (
          <>
            <Pressable
              onPress={() => setLedgerOpen((v) => !v)}
              style={[styles.row, { marginTop: Spacing.six }]}
              accessibilityRole="button"
              accessibilityLabel={strings.settlement.howBalance}
            >
              <Text style={[styles.section, { color: t.foreground, marginTop: 0, flex: 1 }]}>
                {strings.settlement.breakdown}
              </Text>
              <ChevronDown
                size={18}
                color={t.mutedForeground}
                style={{ transform: [{ rotate: ledgerOpen ? '180deg' : '0deg' }] }}
              />
            </Pressable>
            {ledgerOpen && (
              <Card style={{ gap: 0, overflow: 'hidden' }}>
                {/*
                  Only the date and total go on the meta line. "Ödedi X · Payı Y"
                  used to live here too and got truncated on most rows; it is in
                  the detail sheet now, where it has room to be readable.
                */}
                {myLedger.map((entry, idx) => (
                  <Pressable
                    key={entry.id}
                    onPress={() => setDetailId(entry.id)}
                    accessibilityRole="button"
                    accessibilityLabel={strings.settlement.entryDetails(entry.title)}
                    style={({ pressed }) => [
                      styles.ledgerRow,
                      pressed && { backgroundColor: t.accent },
                      (idx < myLedger.length - 1 || mySettlementLedger.length > 0) && {
                        borderBottomWidth: StyleSheet.hairlineWidth,
                        borderBottomColor: t.border,
                      },
                    ]}
                  >
                    <Text style={{ fontSize: 17, width: 26, textAlign: 'center' }}>{entry.icon ?? '📝'}</Text>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ color: t.foreground, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>
                        {entry.title}
                      </Text>
                      <Text style={{ color: t.mutedForeground, fontSize: 11, marginTop: 1 }} numberOfLines={1}>
                        {formatShortDate(entry.date)}  ·  {formatCurrencyTry(entry.amount)}
                      </Text>
                    </View>
                    <Text style={{ fontWeight: '700', fontSize: 13, color: netColor(entry.net) }}>
                      {signed(entry.net)}
                    </Text>
                    <ChevronRight size={16} color={t.mutedForeground} />
                  </Pressable>
                ))}

                {mySettlementLedger.length > 0 && (
                  <>
                    <View style={[styles.ledgerGroupHeader, { backgroundColor: `${t.foreground}05` }]}>
                      <Text style={{ color: t.mutedForeground, fontSize: 11, fontWeight: '700', letterSpacing: 0.3 }}>
                        {strings.settlement.recordedPayments}
                      </Text>
                    </View>
                    {mySettlementLedger.map((entry, idx) => (
                      <View
                        key={entry.id}
                        style={[
                          styles.ledgerRow,
                          idx < mySettlementLedger.length - 1 && {
                            borderBottomWidth: StyleSheet.hairlineWidth,
                            borderBottomColor: t.border,
                          },
                        ]}
                      >
                        <View style={[styles.ledgerBadge, { backgroundColor: t.positiveMuted }]}>
                          <Check size={13} color={t.positive} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text style={{ color: t.foreground, fontSize: 13, fontWeight: '600' }} numberOfLines={1}>
                            {entry.title}
                          </Text>
                          <Text style={{ color: t.mutedForeground, fontSize: 11, marginTop: 1 }} numberOfLines={1}>
                            {formatShortDate(entry.date)}  ·  {formatCurrencyTry(entry.amount)}
                          </Text>
                        </View>
                        <Text style={{ fontWeight: '700', fontSize: 13, color: netColor(entry.net) }}>
                          {signed(entry.net)}
                        </Text>
                        {/* Aligns with the expense rows, which are inset by a chevron. */}
                        <View style={{ width: 16 }} />
                      </View>
                    ))}
                  </>
                )}

                <View style={[styles.ledgerFooterBlock, { borderTopColor: t.border, backgroundColor: `${t.foreground}08` }]}>
                  <View style={styles.ledgerFooterRow}>
                    <Text style={{ flex: 1, color: t.mutedForeground, fontSize: 12 }}>{strings.group.expenses}</Text>
                    <Text style={{ fontWeight: '600', fontSize: 13, color: t.foreground }}>
                      {signed(expenseNet)}
                    </Text>
                  </View>
                  {mySettlementLedger.length > 0 && (
                    <View style={styles.ledgerFooterRow}>
                      <Text style={{ flex: 1, color: t.mutedForeground, fontSize: 12 }}>{strings.settlement.payments}</Text>
                      <Text style={{ fontWeight: '600', fontSize: 13, color: t.foreground }}>
                        {signed(settlementNet)}
                      </Text>
                    </View>
                  )}
                  <View style={[styles.ledgerFooterRow, styles.ledgerNetRow, { borderTopColor: t.border }]}>
                    <Text style={{ flex: 1, color: t.foreground, fontSize: 13, fontWeight: '700' }}>
                      {strings.settlement.netBalance}
                    </Text>
                    <Text style={{ fontWeight: '800', fontSize: 14, color: netColor(myBalance) }}>
                      {signed(myBalance)}
                    </Text>
                  </View>
                </View>
              </Card>
            )}
          </>
        )}
      </ScrollView>

      <PaymentAmountSheet
        payment={customPayment}
        onClose={() => setCustomPayment(null)}
        onSubmit={handleCustomAmount}
      />
      <ExpenseLedgerSheet
        entry={detailEntry}
        payers={detailEntry ? splitData.getPayers(detailEntry.id) : []}
        shares={detailEntry ? splitData.getShares(detailEntry.id) : []}
        currentUserId={user?.id ?? ''}
        groupId={gid}
        nameFor={nameFor}
        onClose={() => setDetailId(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Spacing.two,
  },
  iconBtn: { padding: Spacing.two },
  topTitle: { fontSize: 18, fontWeight: '700' },
  body: { padding: Spacing.five, gap: Spacing.four },
  muted: { fontSize: 14 },
  big: { fontSize: 22, fontWeight: '800', marginTop: Spacing.one },
  cardTitle: { fontSize: 13, marginBottom: Spacing.one },
  balance: { fontSize: 28, fontWeight: '800' },
  section: { fontSize: 16, fontWeight: '700', marginTop: Spacing.four },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  settleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  customAmount: { alignSelf: 'flex-end', marginTop: Spacing.two },
  arrowRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  iconContainer: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  ledgerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
  },
  ledgerGroupHeader: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one + 2,
  },
  ledgerBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ledgerFooterBlock: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingLeft: Spacing.three,
    // Lines the amounts up with the rows' net column, which is inset by the
    // chevron (16) plus its gap that the footer doesn't have.
    paddingRight: Spacing.three + Spacing.two + 16,
    paddingVertical: Spacing.two,
  },
  ledgerFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: 3,
  },
  ledgerNetRow: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: Spacing.one,
    paddingTop: Spacing.two,
  },
});
