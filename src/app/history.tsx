import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { Stat, StatRow } from '@/components/Stat';
import { dayIndex } from '@/core/clock';
import { mean } from '@/core/stats';
import { useApp } from '@/state/appStore';
import { useRealNow } from '@/state/context';
import { useSessions, type SessionSummary } from '@/storage/sessionStore';
import {
  Divider,
  Header,
  Icon,
  Section,
  Segmented,
  Sparkline,
  Text,
  layout,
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
      <Text variant="bodyStrong" tabular>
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

  const { daily, inRange } = useMemo(() => {
    const days = Number(range);
    const today = dayIndex(now);
    const inRange = index.filter(
      (s) =>
        s.mode === mode &&
        today - dayIndex(s.clock) < days &&
        (demoMode || (s.source !== 'scripted' && s.presetId == null)),
    );
    const daily: (number | null)[] = Array.from({ length: days }, () => null);
    for (const s of [...inRange].reverse()) {
      const slot = days - 1 - (today - dayIndex(s.clock));
      if (slot >= 0) daily[slot] = s.score;
    }
    return { daily, inRange };
  }, [index, mode, demoMode, now, range]);

  const scores = inRange.map((s) => s.score);
  const avg = mean(scores);
  const reds = inRange.filter((s) => s.band === 'RED').length;

  const header = (
    <View>
      <Segmented options={RANGES} value={range} onChange={setRange} accessibilityLabel="Range" />
      <View style={styles.summary}>
        <StatRow>
          <Stat label="Average" value={avg == null ? '–' : String(Math.round(avg))} />
          <Stat label="Checks" value={String(inRange.length)} />
          <Stat label="Red days" value={String(reds)} />
        </StatRow>
      </View>
      <Sparkline
        values={daily}
        markIndex={daily.length - 1}
        markColor={inRange[0] ? t.band[inRange[0].band] : undefined}
        height={72}
        accessibilityLabel={`Daily ${modeLabel(mode).toLowerCase()} scores over ${range} days`}
      />
      <Section title={`${modeLabel(mode)} checks`}>
        {inRange.length === 0 && (
          <Text variant="body" tone="secondary">
            No checks in this period yet.
          </Text>
        )}
      </Section>
    </View>
  );

  return (
    <View style={[styles.root, { backgroundColor: t.bg, paddingTop: insets.top }]}>
      <Header title="History" onBack={() => router.back()} />
      <FlatList
        data={inRange}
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
  summary: { paddingVertical: space.xl },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingVertical: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
