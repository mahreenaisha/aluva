import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { HistoryChart } from '@/components/HistoryChart';
import { summarizeHistory } from '@/components/historySummary';
import { Stat, StatRow } from '@/components/Stat';
import { useApp } from '@/state/appStore';
import { useRealNow } from '@/state/context';
import { reloadSessions, useSessions, type SessionSummary } from '@/storage/sessionStore';
import {
  Divider,
  Header,
  Icon,
  Segmented,
  Text,
  layout,
  radius,
  space,
  useTheme,
} from '@/ui';
import { formatSessionDate, modeLabel } from '@/ui/format';
import { verdictLabel } from '@/core/prescriptions';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const RANGES = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
] as const;

function SessionRow({ s, now }: { s: SessionSummary; now: number }) {
  const t = useTheme();
  return (
    <Pressable
      onPress={() => router.push(`/result/${s.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${formatSessionDate(s.clock, now)}, ${modeLabel(s.mode)}, score ${s.score}, ${verdictLabel(s.mode, s.band)}`}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: t.surface }]}
    >
      <View style={[styles.dot, { backgroundColor: t.band[s.band] }]} />
      <View style={styles.flex}>
        <Text variant="body">{formatSessionDate(s.clock, now)}</Text>
        <Text variant="caption" tone="secondary">
          {modeLabel(s.mode)} · {verdictLabel(s.mode, s.band)}
          {s.source === 'scripted' ? ' · demo' : ''}
          {s.deep ? ' · 3-min' : ''}
        </Text>
      </View>
      <Text variant="bodyStrong" tabular tone={s.band}>
        {s.score}
      </Text>
      <Icon name="chevron-right" size={18} color={t.textTertiary} />
    </Pressable>
  );
}

export default function History() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const now = useRealNow();
  const mode = useApp((s) => s.mode);
  const demoMode = useApp((s) => s.demoMode);
  const index = useSessions((s) => s.index);
  const [range, setRange] = useState<'7' | '30'>('7');
  useFocusEffect(
    useCallback(() => {
      reloadSessions();
    }, []),
  );

  const summary = useMemo(
    () => summarizeHistory(index, mode, now, Number(range), demoMode),
    [index, mode, demoMode, now, range],
  );

  const header = (
    <View>
      <Segmented options={RANGES} value={range} onChange={setRange} accessibilityLabel="Range" />
      <View style={[styles.card, { backgroundColor: t.surface }]}>
        <StatRow>
          <Stat
            label="Avg score"
            value={summary.average == null ? '–' : String(Math.round(summary.average))}
          />
          <Stat label="Days" value={String(summary.daysChecked)} />
          <Stat label="Red days" value={String(summary.redDays)} />
        </StatRow>
        <Text variant="caption" tone="secondary">
          {summary.daysChecked > 0
            ? 'Each day counts once (latest check). Dashed lines mark 50 and 75.'
            : 'Each day counts once, using your latest check. Take a check to plot your daily trend.'}
        </Text>
        {summary.daysChecked > 0 && (
          <HistoryChart
            days={summary.days}
            height={132}
            accessibilityLabel={`Daily ${modeLabel(mode).toLowerCase()} scores over ${range} days`}
          />
        )}
      </View>
      <Text variant="overline" tone="secondary" style={styles.listTitle}>
        {modeLabel(mode)} checks
      </Text>
      {summary.sessions.length === 0 && (
        <Text variant="body" tone="secondary">
          No checks in this period yet.
        </Text>
      )}
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: t.bg, paddingTop: insets.top }]}>
      <Header title="History" onBack={() => router.back()} />
      <FlatList
        data={summary.sessions}
        keyExtractor={(s) => s.id}
        renderItem={({ item }) => <SessionRow s={item} now={now} />}
        ItemSeparatorComponent={Divider}
        ListHeaderComponent={header}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + space.xl }]}
        initialNumToRender={12}
        windowSize={5}
        removeClippedSubviews
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  list: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: layout.gutter,
  },
  card: { marginTop: space.lg, padding: space.lg, borderRadius: radius.lg, gap: space.md },
  listTitle: { marginTop: space.xl, marginBottom: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 60,
    paddingVertical: space.sm,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
