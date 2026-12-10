import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text, space } from '@/ui';

export const Stat = memo(function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat} accessible accessibilityLabel={`${label}: ${value}`}>
      <Text variant="score" tabular style={styles.value} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text variant="caption" tone="secondary" numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
});

export function StatRow({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.lg },
  stat: { flex: 1, gap: 2 },
  value: { fontSize: 26, lineHeight: 32, letterSpacing: -0.5 },
});
