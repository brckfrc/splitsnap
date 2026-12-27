import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ExpenseForm } from '@/components/expense-form/expense-form';
import { ReceiptScanSection } from '@/components/expense-form/receipt-scan-section';
import { Button } from '@/components/ui/button';
import { ImageViewerModal } from '@/components/ui/image-viewer-modal';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/contexts/auth-context';
import { useExpenseForm } from '@/hooks/use-expense-form';
import { useGroupAggregates } from '@/hooks/use-group-aggregates';
import { useReceiptScan } from '@/hooks/use-receipt-scan';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { uploadReceipt } from '@/services/receipts';
import { splitData } from '@/services/split-data';
import { apiErrorMessage } from '@/utils/api-errors';
import { goBackOr } from '@/utils/navigation';
import { notify } from '@/utils/notify';

export default function AddExpenseScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const gid = typeof groupId === 'string' ? groupId : groupId?.[0] ?? '';
  const t = useTheme();
  const { user } = useAuth();

  const { members, group } = useGroupAggregates(gid);
  const activeMembers = useMemo(() => members.filter((m) => !m.leftAt), [members]);
  const self = activeMembers.find((m) => m.userId === user?.id);

  const form = useExpenseForm({
    activeMembers,
    defaultPayerId: (self ?? activeMembers[0])?.userId ?? '',
  });
  const receipt = useReceiptScan(form);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    if (!user) {
      notify.error(strings.auth.signInRequired);
      return;
    }
    const payload = form.validate();
    if (!payload) return;

    setSubmitting(true);
    try {
      let receiptStoragePath: string | undefined;
      let receiptFailed = false;
      if (receipt.uri) {
        try {
          receiptStoragePath = await uploadReceipt(receipt.uri, gid);
        } catch {
          // Non-blocking: the expense is still worth saving, but say so —
          // silently dropping the receipt made this look like a viewer bug.
          receiptFailed = true;
        }
      }

      await splitData.addExpense({
        ...payload,
        groupId: gid,
        paidBy: form.payerType === 'single' ? form.paidBy : undefined,
        createdBy: user.id,
        receiptStoragePath,
        ocrSuggestions: receipt.suggestions,
      });
      if (receiptFailed) notify.error(strings.expense.receiptNotUploaded, strings.expense.receiptNotAttached);
      else notify.success(strings.expense.saved);
      goBackOr(router, `/groups/${gid}`);
    } catch (e) {
      notify.error(strings.expense.notSaved, apiErrorMessage(e, strings.common.tryAgain));
    } finally {
      setSubmitting(false);
    }
  }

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

  return (
    <ExpenseForm
      form={form}
      heading={strings.expense.newTitle}
      afterDetails={<ReceiptScanSection receipt={receipt} onOpen={() => setViewerOpen(true)} />}
      onDatePicked={receipt.markDateTouched}
      onSubmit={() => void submit()}
      submitting={submitting}
    >
      <ImageViewerModal visible={viewerOpen} uri={receipt.uri} onClose={() => setViewerOpen(false)} />
    </ExpenseForm>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
