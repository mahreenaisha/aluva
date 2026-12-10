import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { dayIndex, formatClock, toLocalHours } from '@/core/clock';
import { buildPresets, type DemoPreset } from '@/core/demoPresets';
import { newRunEntry } from '@/runner/openResult';
import { useApp } from '@/state/appStore';
import { BandBadge, Button, Divider, Sheet, Text, space } from '@/ui';
import { modeLabel } from '@/ui/format';

const EXPECTED_LABEL = { GREEN: 'Expect Green', AMBER: 'Expect Amber', RED: 'Expect Red' } as const;

export function PresetSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const activatePreset = useApp((s) => s.activatePreset);
  const activeId = useApp((s) => s.activePresetId);
  const deepCheck = useApp((s) => s.deepCheck);
  const presets = useMemo(() => buildPresets(dayIndex(toLocalHours(new Date()))), []);

  const start = (p: DemoPreset, scripted: boolean) => {
    activatePreset(p.id, p.mode);
    onClose();
    if (scripted) {
      router.push({
        pathname: '/check/run',
        params: { scripted: '1', deep: deepCheck ? '1' : '0', entry: newRunEntry() },
      });
    } else router.push('/check/precheck');
  };

  return (
    <Sheet visible={visible} onClose={onClose} title="Demo presets">
      <Text variant="caption" tone="secondary" style={styles.intro}>
        Each preset loads a 72-hour history and a simulated clock. Replay scripted runs a seeded
        session with no camera, so the result is identical every time.
      </Text>
      {presets.map((p, i) => (
        <View key={p.id}>
          {i > 0 && <Divider />}
          <View style={styles.item}>
            <View style={styles.titleRow}>
              <Text variant="bodyStrong" style={styles.flex}>
                {p.title}
                {activeId === p.id ? ' (active)' : ''}
              </Text>
              <BandBadge band={p.expected} label={EXPECTED_LABEL[p.expected]} />
            </View>
            <Text variant="caption" tone="secondary">
              {modeLabel(p.mode)} · clock {formatClock(p.now)} · {p.subtitle}
            </Text>
            <View style={styles.actions}>
              <Button
                label="Replay scripted"
                size="md"
                style={styles.flex}
                onPress={() => start(p, true)}
              />
              <Button
                label="Run live"
                size="md"
                variant="secondary"
                style={styles.flex}
                onPress={() => start(p, false)}
              />
            </View>
          </View>
        </View>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  intro: { marginBottom: space.md },
  item: { paddingVertical: space.lg, gap: space.sm },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  actions: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
});
