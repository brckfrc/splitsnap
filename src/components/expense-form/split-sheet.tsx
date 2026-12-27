import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { SegmentedControl } from '@/components/expense-form/segmented-control';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { HorizontalAvatarPicker } from '@/components/ui/horizontal-avatar-picker';
import { MemberAmountCard } from '@/components/ui/member-amount-card';
import { Spacing } from '@/constants/theme';
import type { ExpenseForm } from '@/hooks/use-expense-form';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { sumEntered } from '@/utils/expense-form';

const SPLIT_TYPES = [
  { value: 'equal', label: strings.expense.splitEqual },
  { value: 'manual', label: strings.expense.splitManual },
] as const;

type Props = { form: ExpenseForm; visible: boolean; onClose: () => void };

/** "Nasıl Bölünecek?": who shares the expense, equally or with an amount each. */
export function SplitSheet({ form, visible, onClose }: Props) {
  const t = useTheme();
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const { activeMembers, selected, manual } = form;

  return (
    <BottomSheet visible={visible} onClose={onClose} title={strings.expense.splitQuestion}>
      <View style={{ gap: Spacing.four }}>
        <SegmentedControl options={SPLIT_TYPES} value={form.splitType} onChange={form.setSplitType} />

        <HorizontalAvatarPicker
          members={activeMembers}
          selectedIds={selected}
          onToggle={form.toggleParticipant}
          onSelectAll={() => form.setSelected(new Set(activeMembers.map((m) => m.userId)))}
          onClearAll={() => form.setSelected(new Set())}
        />

        <View style={[styles.divider, { backgroundColor: t.border }]} />

        {form.splitType === 'equal' ? (
          <Text style={[styles.perPerson, { color: t.mutedForeground }]}>
            {selected.size > 0 && form.amount
              ? strings.expense.perPerson(`₺${form.perPerson.toFixed(2)}`)
              : strings.expense.pickPeopleAndAmount}
          </Text>
        ) : (
          <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
            <View style={{ gap: Spacing.one }}>
              {activeMembers
                .filter((m) => selected.has(m.userId))
                .map((m) => {
                  const raw = manual[m.userId] ?? '';
                  const remaining = form.total - (form.manualTotal - sumEntered([m.userId], manual));
                  return (
                    <MemberAmountCard
                      key={m.userId}
                      member={m}
                      value={raw}
                      isFocused={focusedId === m.userId}
                      onFocus={() => setFocusedId(m.userId)}
                      onBlur={() => setFocusedId(null)}
                      onChangeText={(v) => form.setManualAmount(m.userId, v)}
                      remainingAmount={raw === '' && remaining > 0 ? remaining : 0}
                      onFillRemaining={() => form.setManualAmount(m.userId, remaining.toFixed(2))}
                    />
                  );
                })}
            </View>
          </ScrollView>
        )}

        <Button onPress={onClose}>{strings.common.done}</Button>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  divider: { height: StyleSheet.hairlineWidth, opacity: 0.6 },
  perPerson: { fontSize: 13, textAlign: 'center', marginVertical: Spacing.two },
});
