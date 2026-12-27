import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Radii, Spacing } from '@/constants/theme';
import { APP_STORE_URL, useAppGate } from '@/hooks/use-app-gate';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';
import { X } from '@/lib/icons';
import { useAppConfigStore } from '@/stores/app-config-store';

/** "A new version is out", on the home screen. Closing it hides it until the next version. */
export function UpdateBanner() {
  const t = useTheme();
  const gate = useAppGate();
  const latestBuild = useAppConfigStore((s) => s.config?.latestBuild ?? null);
  const dismissedBuild = useAppConfigStore((s) => s.dismissedBuild);
  const dismissUpdate = useAppConfigStore((s) => s.dismissUpdate);

  if (gate.kind !== 'open' || !gate.updateAvailable || latestBuild === null) return null;
  if (dismissedBuild !== null && dismissedBuild >= latestBuild) return null;

  return (
    <View style={[styles.banner, { backgroundColor: t.muted, borderColor: t.border }]}>
      <Pressable
        style={styles.main}
        accessibilityRole="link"
        accessibilityLabel={strings.appGate.newVersionOpen}
        onPress={() => void Linking.openURL(APP_STORE_URL).catch(() => {})}
      >
        <Text style={[styles.title, { color: t.foreground }]}>{strings.appGate.newVersion}</Text>
        <Text style={[styles.text, { color: t.mutedForeground }]}>{strings.appGate.newVersionText}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={strings.appGate.newVersionClose}
        hitSlop={12}
        onPress={() => dismissUpdate(latestBuild)}
      >
        <X size={18} color={t.mutedForeground} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radii.md,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  main: { flex: 1, gap: 2 },
  title: { fontSize: 15, fontWeight: '600' },
  text: { fontSize: 13 },
});
