import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { formatCurrencyTry } from '@/utils/format';
import { parseAmount, sanitizeAmountInput, validateAmount } from '@/utils/validation';

export type SuggestedPayment = {
  key: string;
  fromUserId: string;
  toUserId: string;
  fromName: string;
  toName: string;
  amount: number;
};

type Props = {
  /** The suggestion being paid with another amount; `null` closes the sheet. */
  payment: SuggestedPayment | null;
  onClose: () => void;
  onSubmit: (payment: SuggestedPayment, amount: number) => void;
};

/** "Farklı tutar": records a part of a suggested payment, or a rounded one. */
export function PaymentAmountSheet({ payment, onClose, onSubmit }: Props) {
  return (
    <BottomSheet visible={payment !== null} onClose={onClose} title={strings.settlement.otherAmountTitle}>
      {payment ? <AmountForm key={payment.key} payment={payment} onClose={onClose} onSubmit={onSubmit} /> : null}
    </BottomSheet>
  );
}

function AmountForm({ payment, onClose, onSubmit }: Props & { payment: SuggestedPayment }) {
  const t = useTheme();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>();

  const typed = parseAmount(text);
  const rest = typed > 0 ? payment.amount - typed : 0;

  function submit() {
    const result = validateAmount(text);
    if (result.error) {
      setError(result.error);
      return;
    }
    onSubmit(payment, typed);
  }

  return (
    <View style={styles.body}>
      <Text style={[styles.hint, { color: t.mutedForeground }]}>
        {strings.settlement.suggestedPayment(payment.fromName, payment.toName, formatCurrencyTry(payment.amount))}
      </Text>
      <Input
        label={strings.settlement.paidAmount}
        testID="payment-amount"
        value={text}
        onChangeText={(value) => {
          setError(undefined);
          setText(sanitizeAmountInput(value));
        }}
        placeholder="0"
        keyboardType="decimal-pad"
        error={error}
      />
      {rest > 0.005 ? (
        <Text style={[styles.hint, { color: t.mutedForeground }]}>{strings.settlement.remaining(formatCurrencyTry(rest))}</Text>
      ) : null}
      <View style={styles.actions}>
        <Button variant="secondary" flex={1} onPress={onClose}>
          {strings.common.cancel}
        </Button>
        <Button flex={1} onPress={submit} disabled={!text.trim()}>
          {strings.common.save}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: Spacing.three },
  hint: { fontSize: 14, lineHeight: 20 },
  actions: { flexDirection: 'row', gap: Spacing.three, marginTop: Spacing.two },
});
