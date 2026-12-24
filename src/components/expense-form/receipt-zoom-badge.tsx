import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { ZoomIn } from '@/lib/icons';

/** Corner hint that a receipt thumbnail opens full screen. */
export function ReceiptZoomBadge() {
  return (
    <View style={styles.badge}>
      <ZoomIn size={16} color="#fff" />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    right: Spacing.two,
    bottom: Spacing.two,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
});
