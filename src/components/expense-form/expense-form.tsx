import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PayerSheet } from '@/components/expense-form/payer-sheet';
import { SplitSheet } from '@/components/expense-form/split-sheet';
import { Button } from '@/components/ui/button';
import { DatePickerModal } from '@/components/ui/date-picker-modal';
import { AvatarStack, FormSection, FormSelectionField } from '@/components/ui/form-selection-card';
import { Input, KEYBOARD_ACCESSORY_ID, KeyboardDoneToolbar } from '@/components/ui/input';
import { APP_TAB_BAR_CONTENT_INSET } from '@/constants/layout';
import { Spacing } from '@/constants/theme';
import type { ExpenseForm as ExpenseFormState } from '@/hooks/use-expense-form';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { ArrowLeft } from '@/lib/icons';
import type { GroupMember } from '@/types';
import { parseAmount } from '@/utils/validation';
import { goBackOr } from '@/utils/navigation';

const EMOJI_LIST = ['📝', '🍔', '🛒', '🚕', '🏠', '🎮', '🏥', '👕', '🐾', '🍻', '🎁', '✈️', '☕️', '🍿', '🎬'];

type Props = {
  form: ExpenseFormState;
  heading: string;
  /** Shown at the right end of the top bar. */
  headerAction?: ReactNode;
  /** Section above the expense details. */
  beforeDetails?: ReactNode;
  /** Section between the expense details and the payer. */
  afterDetails?: ReactNode;
  /** Called when the user confirms a date in the picker. */
  onDatePicked?: () => void;
  onSubmit: () => void;
  submitting: boolean;
  /** Blocks the save button without a spinner, while something else is running. */
  submitDisabled?: boolean;
  /** Modals that belong to the screen. */
  children?: ReactNode;
};

/** The whole add / edit expense screen, apart from the receipt sections and the save call. */
export function ExpenseForm({
  form,
  heading,
  headerAction,
  beforeDetails,
  afterDetails,
  onDatePicked,
  onSubmit,
  submitting,
  submitDisabled = false,
  children,
}: Props) {
  const t = useTheme();
  const [showIconPicker, setShowIconPicker] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showPayers, setShowPayers] = useState(false);
  const [showSplit, setShowSplit] = useState(false);

  const payer = form.activeMembers.find((m) => m.userId === form.paidBy);
  const payers = form.activeMembers.filter((m) => parseAmount(form.payerAmounts[m.userId] ?? '') > 0);
  const participants = form.activeMembers.filter((m) => form.selected.has(m.userId));

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: t.background }]} edges={['top']}>
      <KeyboardDoneToolbar />
      <View style={[styles.topBar, { borderBottomColor: t.border }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.common.back}
          onPress={() => goBackOr(router, '/groups')}
          style={styles.iconBtn}
        >
          <ArrowLeft size={22} color={t.foreground} />
        </Pressable>
        <Text style={[styles.topTitle, { color: t.foreground }]} accessibilityRole="header">
          {heading}
        </Text>
        {headerAction}
      </View>

      <ScrollView
        contentContainerStyle={[styles.form, { paddingBottom: APP_TAB_BAR_CONTENT_INSET + Spacing.five }]}
        keyboardShouldPersistTaps="handled"
      >
        {beforeDetails}

        <FormSection title={strings.expense.info}>
          <View style={{ gap: Spacing.two }}>
            <Text style={[styles.label, { color: t.foreground }]}>{strings.expense.title}</Text>
            <View style={styles.titleRow}>
              <Pressable
                onPress={() => setShowIconPicker(!showIconPicker)}
                style={[styles.iconBtnBig, { backgroundColor: t.inputBackground }]}
                accessibilityRole="button"
                accessibilityLabel={strings.expense.pickIcon}
              >
                <Text style={{ fontSize: 24 }}>{form.icon}</Text>
              </Pressable>
              <View style={{ flex: 1 }}>
                <Input
                  value={form.title}
                  onChangeText={form.setTitle}
                  placeholder={strings.expense.titlePlaceholder}
                  error={form.titleError ?? undefined}
                />
              </View>
            </View>
          </View>
          {showIconPicker && (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.iconList}>
              {EMOJI_LIST.map((emoji) => (
                <Pressable
                  key={emoji}
                  onPress={() => {
                    form.setPickedIcon(emoji);
                    setShowIconPicker(false);
                  }}
                  style={[
                    styles.iconOption,
                    { backgroundColor: form.pickedIcon === emoji ? `${t.primary}22` : t.inputBackground },
                  ]}
                >
                  <Text style={{ fontSize: 20 }}>{emoji}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
          <View style={{ gap: Spacing.two }}>
            <Text style={[styles.label, { color: t.foreground }]}>{strings.expense.description}</Text>
            <TextInput
              value={form.description}
              onChangeText={form.setDescription}
              placeholder={strings.expense.descriptionPlaceholder}
              placeholderTextColor={t.mutedForeground}
              multiline
              inputAccessoryViewID={Platform.OS === 'ios' ? KEYBOARD_ACCESSORY_ID : undefined}
              style={[styles.textArea, { color: t.foreground, backgroundColor: t.inputBackground }]}
            />
          </View>
          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Input
                label={strings.expense.amount}
                value={form.amount}
                onChangeText={form.setAmount}
                keyboardType="decimal-pad"
                placeholder="0"
                error={form.amountError ?? undefined}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: t.foreground }]}>{strings.expense.date}</Text>
              <Pressable
                onPress={() => setShowDatePicker(true)}
                style={[styles.dateBtn, { backgroundColor: t.inputBackground }]}
                accessibilityRole="button"
                accessibilityLabel={strings.fields.pickDate}
              >
                <Text
                  // "30 September 2026" does not fit at full size.
                  adjustsFontSizeToFit
                  numberOfLines={1}
                  style={{ color: t.foreground, fontSize: 16 }}
                >
                  {form.date.toLocaleDateString(strings.locale, { day: 'numeric', month: 'long', year: 'numeric' })}
                </Text>
              </Pressable>
              <DatePickerModal
                visible={showDatePicker}
                value={form.date}
                maximumDate={new Date()}
                onConfirm={(d) => {
                  form.setDate(d);
                  setShowDatePicker(false);
                  onDatePicked?.();
                }}
                onCancel={() => setShowDatePicker(false)}
              />
            </View>
          </View>
        </FormSection>

        {afterDetails}

        <FormSection title={strings.expense.whoPaid}>
          <FormSelectionField
            value={
              form.payerType === 'single'
                ? memberStack(payer ? [payer] : [], payer?.user.name ?? '')
                : memberStack(payers, strings.expense.payersCount(payers.length))
            }
            placeholder={strings.expense.pickPayer}
            onPress={() => setShowPayers(true)}
          />
        </FormSection>

        <FormSection title={strings.expense.split}>
          <FormSelectionField
            value={memberStack(
              participants,
              strings.expense.splitSummary(form.splitType === 'equal', form.selected.size),
            )}
            onPress={() => setShowSplit(true)}
          />
        </FormSection>
        <View style={{ height: Spacing.four }} />

        <PayerSheet form={form} visible={showPayers} onClose={() => setShowPayers(false)} />
        <SplitSheet form={form} visible={showSplit} onClose={() => setShowSplit(false)} />

        <View style={styles.footerBtns}>
          <Button variant="secondary" style={{ flex: 1 }} onPress={() => goBackOr(router, '/groups')}>
            {strings.common.cancel}
          </Button>
          <Button style={{ flex: 1 }} onPress={onSubmit} loading={submitting} disabled={submitting || submitDisabled}>
            {strings.common.save}
          </Button>
        </View>
      </ScrollView>

      {children}
    </SafeAreaView>
  );
}

function memberStack(members: GroupMember[], label: string): ReactNode {
  if (members.length === 0) return '';
  return <AvatarStack avatars={members.map((m) => m.user.avatar ?? '👤')} label={label} />;
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  iconBtn: { padding: Spacing.two },
  topTitle: { flex: 1, fontSize: 18, fontWeight: '700' },
  form: { padding: Spacing.five, gap: Spacing.five },
  label: { fontSize: 14, fontWeight: '500' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  iconBtnBig: {
    width: 48,
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconList: { gap: Spacing.two, paddingBottom: Spacing.one },
  iconOption: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textArea: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
    padding: Spacing.four,
    minHeight: 72,
    fontSize: 16,
  },
  row2: { flexDirection: 'row', gap: Spacing.three },
  dateBtn: {
    borderRadius: 12,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    minHeight: 48,
    justifyContent: 'center',
    marginTop: Spacing.two,
  },
  footerBtns: { flexDirection: 'row', gap: Spacing.three, marginTop: Spacing.two },
});
