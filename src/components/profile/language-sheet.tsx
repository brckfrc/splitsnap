import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { BottomSheet } from '@/components/ui/bottom-sheet';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { language, strings } from '@/i18n';
import { changeLanguage, LANGUAGES, type Language } from '@/i18n/language';
import { Check } from '@/lib/icons';

type Props = { visible: boolean; onClose: () => void };

/** Each language under its own name, so it can be found from the wrong one. */
export function LanguageSheet({ visible, onClose }: Props) {
  const t = useTheme();
  const [selected, setSelected] = useState<Language>(language);

  function choose(code: Language) {
    if (code === language) {
      onClose();
      return;
    }
    // The app restarts right after this; the check mark moves in the meantime.
    setSelected(code);
    void changeLanguage(code);
  }

  return (
    <BottomSheet visible={visible} onClose={onClose} title={strings.profile.languageTitle}>
      <View style={styles.options}>
        {LANGUAGES.map(({ code, name }) => (
          <Pressable
            key={code}
            accessibilityRole="button"
            accessibilityState={{ selected: code === selected }}
            disabled={selected !== language}
            onPress={() => choose(code)}
            style={({ pressed }) => [
              styles.option,
              (pressed || code === selected) && { backgroundColor: t.accent },
            ]}
          >
            <Text style={[styles.name, { color: t.foreground }]}>{name}</Text>
            {code === selected ? <Check size={18} color={t.primary} /> : null}
          </Pressable>
        ))}
        <Text style={[styles.hint, { color: t.mutedForeground }]}>{strings.profile.languageHint}</Text>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  options: { gap: Spacing.one },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.four,
    borderRadius: 12,
  },
  name: { flex: 1, fontSize: 16, fontWeight: '600' },
  hint: { fontSize: 13, lineHeight: 18, marginTop: Spacing.two, paddingHorizontal: Spacing.one },
});
