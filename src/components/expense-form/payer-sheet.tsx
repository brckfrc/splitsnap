import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { SegmentedControl } from '@/components/expense-form/segmented-control';
import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { HorizontalAvatarPicker } from '@/components/ui/horizontal-avatar-picker';
import { MemberAmountCard } from '@/components/ui/member-amount-card';
import { Spacing } from '@/constants/theme';
import type { ExpenseForm } from '@/hooks/use-expense-form';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { Check } from '@/lib/icons';
import { sumEntered, togglePayer } from '@/utils/expense-form';

const PAYER_TYPES = [
  { value: 'single', label: strings.expense.onePayer },
  { value: 'multiple', label: strings.expense.severalPayers },
] as const;

type Props = { form: ExpenseForm; visible: boolean; onClose: () => void };

/** "Kim Ödedi?": one payer from a list, or several with an amount each. */
export function PayerSheet({ form, visible, onClose }: Props) {
  const t = useTheme();
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const { activeMembers, paidBy, payerAmounts, setPayerAmounts } = form;

  return (
    <BottomSheet visible={visible} onClose={onClose} title={strings.expense.whoPaidQuestion}>
      <View style={{ gap: Spacing.four }}>
        <SegmentedControl options={PAYER_TYPES} value={form.payerType} onChange={form.setPayerType} />

        {form.payerType === 'single' ? (
          <ScrollView style={{ maxHeight: 250 }} showsVerticalScrollIndicator={false}>
            <View style={{ gap: Spacing.two }}>
              {activeMembers.map((m) => {
                const isSelected = paidBy === m.userId;
                return (
                  <Pressable
                    key={m.userId}
                    onPress={() => {
                      form.setPaidBy(m.userId);
                      onClose();
                    }}
                    style={[
                      styles.choice,
                      {
                        borderColor: isSelected ? t.primary : 'transparent',
                        backgroundColor: isSelected ? `${t.primary}12` : t.inputBackground,
                      },
                    ]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: isSelected }}
                  >
                    <View style={[styles.avatar, { backgroundColor: `${t.primary}18` }]}>
                      <Text>{m.user.avatar ?? '👤'}</Text>
                    </View>
                    <Text style={{ color: t.foreground, fontWeight: '600', flex: 1 }}>{m.user.name}</Text>
                    {isSelected && <Check size={18} color={t.primary} />}
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        ) : (
          <View style={{ gap: Spacing.three }}>
            <HorizontalAvatarPicker
              members={activeMembers}
              selectedIds={new Set(Object.keys(payerAmounts))}
              onToggle={(userId) => setPayerAmounts((prev) => togglePayer(prev, userId))}
              onSelectAll={() => setPayerAmounts(Object.fromEntries(activeMembers.map((m) => [m.userId, '0'])))}
              onClearAll={() => setPayerAmounts({})}
            />

            <View style={[styles.divider, { backgroundColor: t.border }]} />

            <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
              <View style={{ gap: Spacing.one }}>
                {activeMembers
                  .filter((m) => m.userId in payerAmounts)
                  .map((m) => {
                    const raw = payerAmounts[m.userId];
                    const isEmpty = raw === '' || raw === '0';
                    const others = Object.keys(payerAmounts).filter((id) => id !== m.userId);
                    const remaining = form.total - sumEntered(others, payerAmounts);
                    return (
                      <MemberAmountCard
                        key={m.userId}
                        member={m}
                        value={isEmpty ? '' : raw}
                        isFocused={focusedId === m.userId}
                        onFocus={() => setFocusedId(m.userId)}
                        onBlur={() => setFocusedId(null)}
                        onChangeText={(v) => form.setPayerAmount(m.userId, v)}
                        remainingAmount={isEmpty && remaining > 0 ? remaining : 0}
                        onFillRemaining={() => form.setPayerAmount(m.userId, remaining.toFixed(2))}
                      />
                    );
                  })}
              </View>
            </ScrollView>

            <Button onPress={onClose}>{strings.common.done}</Button>
          </View>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    padding: Spacing.three,
    borderRadius: 12,
    borderWidth: 2,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: { height: StyleSheet.hairlineWidth, opacity: 0.6 },
});
