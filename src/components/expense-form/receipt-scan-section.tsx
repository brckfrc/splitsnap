import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { ReceiptZoomBadge } from '@/components/expense-form/receipt-zoom-badge';
import { Button } from '@/components/ui/button';
import { FormSection } from '@/components/ui/form-selection-card';
import { Spacing } from '@/constants/theme';
import type { ReceiptScanState } from '@/hooks/use-receipt-scan';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { Camera, Image as ImageIcon } from '@/lib/icons';

type Props = { receipt: ReceiptScanState; onOpen: () => void };

/** Attach a receipt photo to a new expense and show what the scan read. */
export function ReceiptScanSection({ receipt, onOpen }: Props) {
  const t = useTheme();
  const { uri, loading, notice } = receipt;

  return (
    <FormSection title={strings.receipt.photoOptional}>
      {/* Keyed so the thumbnail's width is not carried over to the first button. */}
      {uri ? (
        <View key="photo" style={{ gap: Spacing.three }}>
          <Pressable
            style={[styles.thumbWrap, { backgroundColor: t.inputBackground }]}
            onPress={onOpen}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel={strings.receipt.openFullScreen}
          >
            <Image source={{ uri }} style={styles.thumb} resizeMode="cover" />
            {loading ? (
              <View style={styles.overlay}>
                <ActivityIndicator color="#fff" />
                <Text style={styles.overlayText}>{strings.receipt.reading}</Text>
              </View>
            ) : (
              <ReceiptZoomBadge />
            )}
          </Pressable>

          {!loading && notice ? (
            <Text style={{ color: notice.tone === 'warn' ? '#D97706' : t.mutedForeground, fontSize: 13 }}>
              {notice.tone === 'warn' ? `⚠️ ${notice.text}` : `✓ ${notice.text}`}
            </Text>
          ) : null}

          <Button variant="secondary" size="sm" onPress={receipt.remove} disabled={loading}>
            {strings.receipt.removePhoto}
          </Button>
        </View>
      ) : (
        <View key="pick" style={styles.row}>
          <Pressable
            onPress={() => void receipt.pickFromCamera()}
            style={[styles.upload, { borderColor: t.border, backgroundColor: t.inputBackground }]}
            accessibilityRole="button"
            accessibilityLabel={strings.receipt.takePhoto}
          >
            <Camera size={24} color={t.mutedForeground} />
            <Text style={[styles.uploadLabel, { color: t.foreground }]} numberOfLines={2}>
              {strings.receipt.takePhoto}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => void receipt.pickFromGallery()}
            style={[styles.upload, { borderColor: t.border, backgroundColor: t.inputBackground }]}
            accessibilityRole="button"
            accessibilityLabel={strings.receipt.pickPhoto}
          >
            <ImageIcon size={24} color={t.mutedForeground} />
            <Text style={[styles.uploadLabel, { color: t.foreground }]} numberOfLines={2}>
              {strings.receipt.pickPhoto}
            </Text>
          </Pressable>
        </View>
      )}
    </FormSection>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Spacing.three },
  thumbWrap: { position: 'relative', width: '100%', height: 160, borderRadius: 10, overflow: 'hidden' },
  thumb: { width: '100%', height: '100%' },
  overlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: 10,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  overlayText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  upload: {
    // flex (not width: '50%') keeps the two halves equal without the row gap
    // pushing their combined width past the container.
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderRadius: 12,
    paddingVertical: Spacing.four,
    paddingHorizontal: Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
  },
  uploadLabel: { fontWeight: '600', fontSize: 13, textAlign: 'center' },
});
