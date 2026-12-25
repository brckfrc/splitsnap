import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExpenseForm } from '@/components/expense-form/expense-form';
import { ReceiptZoomBadge } from '@/components/expense-form/receipt-zoom-badge';
import { Button } from '@/components/ui/button';
import { FormSection } from '@/components/ui/form-selection-card';
import { ImageViewerModal } from '@/components/ui/image-viewer-modal';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useExpenseForm, type ExpenseFormInitial } from '@/hooks/use-expense-form';
import { useGroupAggregates } from '@/hooks/use-group-aggregates';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { Trash2 } from '@/lib/icons';
import { getReceiptSignedUrl } from '@/services/receipts';
import { splitData, useSplitDataStore } from '@/services/split-data';
import type { Expense } from '@/types';
import { apiErrorMessage } from '@/utils/api-errors';
import { fromDateString } from '@/utils/expense-form';
import { goBackOr } from '@/utils/navigation';
import { notify } from '@/utils/notify';

export default function EditExpenseScreen() {
  const { groupId, expenseId } = useLocalSearchParams<{ groupId: string; expenseId: string }>();
  const gid = typeof groupId === 'string' ? groupId : groupId?.[0] ?? '';
  const eid = typeof expenseId === 'string' ? expenseId : expenseId?.[0] ?? '';
  const t = useTheme();
  const expense = useSplitDataStore((s) => s.expenses.find((e) => e.id === eid));

  if (!expense) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: t.background }]}>
        <Text style={{ color: t.mutedForeground }}>{strings.expense.notFound}</Text>
        <Button variant="secondary" onPress={() => goBackOr(router, `/groups/${gid}`)} style={{ marginTop: Spacing.four }}>
          {strings.common.back}
        </Button>
      </SafeAreaView>
    );
  }

  // Mounted only once the expense is known, because the form reads it once.
  return <EditExpenseForm key={eid} expense={expense} groupId={gid} />;
}

/** The form's starting values, from the store as it is now. */
function initialValues(expense: Expense, fallbackPayerId: string): ExpenseFormInitial {
  const payers = splitData.getPayers(expense.id);
  const shares = splitData.getShares(expense.id);
  const topPayer = [...payers].sort((a, b) => b.amount - a.amount)[0];
  return {
    title: expense.title,
    description: expense.description ?? '',
    amount: String(expense.amount),
    date: fromDateString(expense.date),
    icon: expense.icon,
    paidBy: topPayer?.userId ?? fallbackPayerId,
    payerType: payers.length > 1 ? 'multiple' : 'single',
    payerAmounts: Object.fromEntries(payers.map((p) => [p.userId, String(p.amount)])),
    splitType: expense.splitType,
    participantIds: shares.map((s) => s.userId),
    manual:
      expense.splitType === 'manual' ? Object.fromEntries(shares.map((s) => [s.userId, String(s.amount)])) : {},
  };
}

function EditExpenseForm({ expense, groupId }: { expense: Expense; groupId: string }) {
  const t = useTheme();
  const { user } = useAuth();
  const { members } = useGroupAggregates(groupId);
  const activeMembers = useMemo(() => members.filter((m) => !m.leftAt), [members]);
  const defaultPayerId = user?.id ?? activeMembers[0]?.userId ?? '';

  const [initial] = useState(() => initialValues(expense, defaultPayerId));
  const form = useExpenseForm({ activeMembers, defaultPayerId, initial });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [receiptFailed, setReceiptFailed] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);
  useEffect(() => {
    if (!expense.receiptImageUrl) return;
    void getReceiptSignedUrl(expense.receiptImageUrl).then((url) => {
      setReceiptUrl(url);
      setReceiptFailed(!url);
    });
  }, [expense.receiptImageUrl]);

  async function save() {
    const payload = form.validate();
    if (!payload) return;
    setSaving(true);
    try {
      await splitData.updateExpense({ ...payload, expenseId: expense.id, groupId });
      notify.success(strings.expense.updated);
      goBackOr(router, `/groups/${groupId}`);
    } catch (e) {
      notify.error(strings.expense.notSaved, apiErrorMessage(e, strings.common.tryAgain));
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await splitData.deleteExpense(expense.id, groupId);
      notify.success(strings.expense.deleted);
      goBackOr(router, `/groups/${groupId}`);
    } catch (e) {
      notify.error(strings.expense.notDeleted, apiErrorMessage(e, strings.common.tryAgain));
    } finally {
      setDeleting(false);
    }
  }

  function confirmRemove() {
    Alert.alert(strings.common.delete, strings.expense.deleteConfirm, [
      { text: strings.common.cancel, style: 'cancel' },
      { text: strings.common.delete, style: 'destructive', onPress: () => void remove() },
    ]);
  }

  return (
    <ExpenseForm
      form={form}
      heading={strings.expense.details}
      headerAction={
        <Pressable
          accessibilityLabel={strings.expense.deleteExpense}
          accessibilityRole="button"
          accessibilityState={{ disabled: saving || deleting, busy: deleting }}
          disabled={saving || deleting}
          onPress={confirmRemove}
          style={[styles.iconBtn, saving && styles.disabled]}
        >
          {deleting ? <ActivityIndicator color={t.destructive} /> : <Trash2 size={22} color={t.destructive} />}
        </Pressable>
      }
      beforeDetails={
        // A receipt that can't be fetched or decoded is treated as no receipt at
        // all: expenses uploaded before the ArrayBuffer upload fix point at
        // zero-byte objects that will never load, and an error row for them is
        // noise the user can't act on (there is no re-upload UI here).
        expense.receiptImageUrl && !receiptFailed ? (
          <FormSection title={strings.receipt.title}>
            {receiptUrl ? (
              <Pressable
                onPress={() => setViewerOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={strings.receipt.openFullScreen}
              >
                <View style={[styles.receipt, { backgroundColor: t.inputBackground }]}>
                  <Image
                    source={{ uri: receiptUrl }}
                    style={styles.receiptImage}
                    resizeMode="cover"
                    onError={() => setReceiptFailed(true)}
                  />
                  <ReceiptZoomBadge />
                </View>
              </Pressable>
            ) : (
              <Text style={{ color: t.mutedForeground, fontSize: 13 }}>{strings.receipt.loading}</Text>
            )}
          </FormSection>
        ) : null
      }
      onSubmit={() => void save()}
      submitting={saving}
      submitDisabled={deleting}
    >
      <ImageViewerModal visible={viewerOpen} uri={receiptUrl} onClose={() => setViewerOpen(false)} />
    </ExpenseForm>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.five },
  iconBtn: { padding: Spacing.two },
  disabled: { opacity: 0.5 },
  receipt: { width: '100%', height: 180, borderRadius: 10, overflow: 'hidden' },
  receiptImage: { width: '100%', height: '100%' },
});
