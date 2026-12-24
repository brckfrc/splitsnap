import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { Alert } from 'react-native';

import type { ExpenseForm } from '@/hooks/use-expense-form';
import { parseReceipt, type ReceiptScan } from '@/services/receipt-parse';
import { fromDateString } from '@/utils/expense-form';
import { formatCurrency } from '@/utils/format';

export type ReceiptNotice = { tone: 'ok' | 'warn'; text: string };

/** Status line shown under the receipt thumbnail once the scan settles. */
function noticeFor(scan: ReceiptScan): ReceiptNotice {
  switch (scan.status) {
    case 'no_text':
      return {
        tone: 'warn',
        text: 'Görüntüde okunabilir yazı bulunamadı. Fiş fotoğrafı olduğundan emin olun, bilgileri elle girebilirsiniz.',
      };
    case 'empty':
      return { tone: 'warn', text: 'Fiş bilgileri okunamadı. Tutar ve tarihi elle girin.' };
    case 'failed':
      return { tone: 'warn', text: 'Fiş okunamadı. Fotoğraf yine de eklendi, bilgileri elle girin.' };
    case 'filled': {
      const { total, date, merchantName, currency } = scan.result;
      if (currency != null && currency !== 'TRY') {
        return { tone: 'warn', text: `Bu fiş ${currency} cinsinden, tutarı kendiniz girin.` };
      }
      const detail = [total != null ? formatCurrency(total) : null, date, merchantName].filter(Boolean).join(' · ');
      return total == null
        ? { tone: 'warn', text: `Fiş okundu (${detail}) ama tutar bulunamadı, elle girin.` }
        : { tone: 'ok', text: `Otomatik dolduruldu: ${detail}` };
    }
  }
}

/** Receipt capture and OCR autofill for a new expense. */
export function useReceiptScan(form: ExpenseForm) {
  const [uri, setUri] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [scan, setScan] = useState<ReceiptScan | null>(null);

  /** Values the last scan wrote into the form, so a replacement receipt can
   *  overwrite them without clobbering anything the user typed. */
  const autofilledRef = useRef<{ title?: string; amount?: string }>({});
  /** Set once the user picks a date themselves; OCR stops touching it after. */
  const dateTouchedRef = useRef(false);

  function autofill({ result }: ReceiptScan) {
    const { merchantName, total, currency, date } = result;
    // A field may be (re)filled while it is empty or still holds the value a
    // previous scan put there; anything else is the user's. Checked against the
    // current value: the scan takes seconds, and the user may type meanwhile.
    const previous = autofilledRef.current;
    const next = { ...previous };

    if (merchantName) {
      form.setTitle((current) => (!current.trim() || current === previous.title ? merchantName : current));
      next.title = merchantName;
    }
    if (total != null && (currency == null || currency === 'TRY')) {
      const text = String(total);
      form.setAmount((current) => (!current || current === previous.amount ? text : current));
      next.amount = text;
    }
    autofilledRef.current = next;

    // The date field is never empty (it defaults to today), so ownership is
    // tracked by whether the user has opened the picker rather than by value.
    if (date && !dateTouchedRef.current) {
      const d = fromDateString(date);
      if (!isNaN(d.getTime()) && d <= new Date()) form.setDate(d);
    }
  }

  async function read(pickedUri: string) {
    setUri(pickedUri);
    setScan(null);
    setLoading(true);
    try {
      const parsed = await parseReceipt(pickedUri);
      setScan(parsed);
      if (parsed.status === 'filled') autofill(parsed);
    } catch {
      setScan({ status: 'failed', result: {} });
    } finally {
      setLoading(false);
    }
  }

  async function pickFromCamera() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('İzin gerekli', 'Kamera erişimi için izin verin.');
      return;
    }
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!res.canceled && res.assets[0]) await read(res.assets[0].uri);
  }

  async function pickFromGallery() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('İzin gerekli', 'Galeri erişimi için izin verin.');
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (!res.canceled && res.assets[0]) await read(res.assets[0].uri);
  }

  function remove() {
    setUri(null);
    setScan(null);
    setLoading(false);
    // Undo what the discarded receipt filled in, but keep the user's own edits.
    // The date is left alone: it has no empty state, so snapping it back to
    // today would just be another arbitrary value.
    const auto = autofilledRef.current;
    if (auto.title) form.setTitle((current) => (current === auto.title ? '' : current));
    if (auto.amount) form.setAmount((current) => (current === auto.amount ? '' : current));
    autofilledRef.current = {};
  }

  return {
    uri,
    loading,
    notice: scan ? noticeFor(scan) : null,
    /** What to store next to the expense, when the scan found anything. */
    suggestions: scan?.status === 'filled' ? scan.result : undefined,
    pickFromCamera,
    pickFromGallery,
    remove,
    markDateTouched() {
      dateTouchedRef.current = true;
    },
  };
}

export type ReceiptScanState = ReturnType<typeof useReceiptScan>;
