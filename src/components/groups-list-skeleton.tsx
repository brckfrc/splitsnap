import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { Card } from '@/components/ui/card';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { strings } from '@/i18n';

/** Placeholder for the home screen while the first load of a session runs. */
export function GroupsListSkeleton() {
  const t = useTheme();
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) return;
    opacity.value = withRepeat(withTiming(0.45, { duration: 800 }), -1, true);
    return () => cancelAnimation(opacity);
  }, [opacity, reduceMotion]);

  const pulse = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const bar = { backgroundColor: t.muted };

  return (
    <Animated.View
      style={[styles.root, pulse]}
      testID="groups-skeleton"
      accessible
      accessibilityLabel={strings.groups.loading}
    >
      <Card style={styles.card}>
        <View style={[styles.bar, styles.label, bar]} />
        <View style={[styles.bar, styles.amount, bar]} />
        <View style={[styles.bar, styles.line, bar]} />
      </Card>
      <View style={[styles.bar, styles.heading, bar]} />
      {[0, 1, 2].map((i) => (
        <Card key={i} style={styles.card}>
          <View style={[styles.bar, styles.name, bar]} />
          <View style={styles.row}>
            <View style={[styles.bar, styles.meta, bar]} />
            <View style={[styles.bar, styles.meta, bar]} />
          </View>
        </Card>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: { gap: Spacing.four },
  card: { gap: Spacing.three },
  bar: { borderRadius: 6 },
  label: { width: '35%', height: 12 },
  amount: { width: '50%', height: 22 },
  line: { width: '100%', height: 14 },
  heading: { width: '30%', height: 20, marginTop: Spacing.two },
  name: { width: '55%', height: 18 },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  meta: { width: '20%', height: 14 },
});
