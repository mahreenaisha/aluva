import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { outlookHeadline, OutlookSummary } from '@/components/OutlookSummary';
import { ReadinessGuide } from '@/components/ReadinessGuide';
import { PresetSheet } from '@/components/PresetSheet';
import { dayIndex, formatClock, formatDuration } from '@/core/clock';
import type { Outlook } from '@/core/evaluate';
import { verdictLabel, prescriptionFor } from '@/core/prescriptions';
import { sleepHours } from '@/core/scheduleDraft';
import type { LocalHours, Mode } from '@/core/types';
import { useApp } from '@/state/appStore';
import { useCheckContext, useOutlook } from '@/state/context';
import { useSessions } from '@/storage/sessionStore';
import {
  BandBadge,
  Button,
  Divider,
  IconButton,
  Row,
  ScoreDial,
  Screen,
  Section,
  Segmented,
  Text,
  radius,
  space,
  useTheme,
} from '@/ui';
import { formatWindow } from '@/ui/format';

function uncheckedCopy(
  mode: Mode,
  outlook: Outlook,
  now: LocalHours,
): { title: string; body: string } {
  if (mode === 'athlete') {
    const peak = outlook.peakWindow;
    if (!peak) {
      return {
        title: 'No training window left before your next sleep.',
        body: 'A check still tells you whether today is for hard work or rest.',
      };
    }
    const when = formatWindow(peak, now);
    return peak.meetsFloor
      ? { title: `Your best window is ${when}.`, body: 'Check in to confirm you should use it.' }
      : {
          title: `Best time left is ${when}.`,
          body: 'It is below ideal. Check in before you train.',
        };
  }
  return { title: outlookHeadline(mode, outlook, now), body: 'Check in before you sign on.' };
}

const MODES = [
  { value: 'athlete', label: 'Athlete' },
  { value: 'duty', label: 'Duty' },
] as const;

export default function Home() {
  const t = useTheme();
  const onboarded = useApp((s) => s.onboarded);
  const demoMode = useApp((s) => s.demoMode);
  const deepCheck = useApp((s) => s.deepCheck);
  const setMode = useApp((s) => s.setMode);
  const activatePreset = useApp((s) => s.activatePreset);
  const draft = useApp((s) => s.drafts[s.mode]);
  const ctx = useCheckContext();
  const outlook = useOutlook(ctx);
  const sessions = useSessions((s) => s.index);
  const [presetsOpen, setPresetsOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const today = useMemo(() => {
    const day = dayIndex(ctx.now);
    return sessions.find(
      (s) =>
        s.mode === ctx.mode &&
        dayIndex(s.clock) === day &&
        (ctx.preset ? s.presetId === ctx.preset.id : s.presetId == null),
    );
  }, [sessions, ctx]);

  const scheduleDetail = useMemo(() => {
    if (ctx.preset) return ctx.preset.subtitle;
    const nights = draft.sleeps.length;
    const avg = nights ? draft.sleeps.reduce((a, s) => a + sleepHours(s), 0) / nights : 0;
    const parts = [`${nights} sleep${nights === 1 ? '' : 's'}, avg ${formatDuration(avg)}`];
    if (ctx.mode === 'athlete') parts.push(`${draft.trainings.length} training`);
    else parts.push(`${draft.duties.length} duty leg${draft.duties.length === 1 ? '' : 's'}`);
    return parts.join(' · ');
  }, [ctx, draft]);

  if (!onboarded) return <Redirect href="/onboarding" />;

  const prompt = today ? null : uncheckedCopy(ctx.mode, outlook, ctx.now);
  const header = (
    <View style={styles.header}>
      <Text variant="heading" style={styles.wordmark}>
        Aluva
      </Text>
      <View style={styles.headerIcons}>
        <IconButton icon="help" label="Help" onPress={() => setGuideOpen(true)} />
        <IconButton icon="history" label="History" onPress={() => router.push('/history')} />
        <IconButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
      </View>
    </View>
  );

  return (
    <Screen
      header={header}
      footer={
        <>
          <Button
            label={
              ctx.preset
                ? deepCheck
                  ? 'Start 3-min check (demo)'
                  : 'Start 60s check (demo)'
                : deepCheck
                  ? 'Start 3-min check'
                  : 'Start 60s check'
            }
            onPress={() => router.push('/check/precheck')}
            accessibilityHint="Opens the check instructions"
          />
          {demoMode && (
            <Button label="Demo presets" variant="ghost" onPress={() => setPresetsOpen(true)} />
          )}
        </>
      }
    >
      <Segmented
        options={MODES}
        value={ctx.mode}
        onChange={(m: Mode) => setMode(m)}
        accessibilityLabel="Mode"
      />

      {ctx.preset && (
        <View style={[styles.demo, { backgroundColor: t.surface }]}>
          <View style={styles.flex}>
            <Text variant="label">Demo: {ctx.preset.title}</Text>
            <Text variant="caption" tone="secondary">
              Simulated clock {formatClock(ctx.now)}
            </Text>
          </View>
          <Pressable onPress={() => activatePreset(null)} accessibilityRole="button" hitSlop={12}>
            <Text variant="label">Exit</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.hero}>
        {today ? (
          <Pressable
            onPress={() => router.push(`/result/${today.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`Today's readiness ${today.score}, ${verdictLabel(today.mode, today.band)}. Open result.`}
            style={styles.heroInner}
          >
            <ScoreDial score={today.score} size={200} caption="Readiness" />
            <BandBadge
              band={today.band}
              label={prescriptionFor(today.mode, today.band).verdict}
              size="lg"
            />
            <Text variant="caption" tone="secondary">
              Checked at {formatClock(today.clock)}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.heroInner}>
            <Text variant="heading" align="center" style={styles.heroCopy}>
              {prompt?.title}
            </Text>
            <Text variant="body" tone="secondary" align="center" style={styles.heroCopy}>
              {prompt?.body}
            </Text>
          </View>
        )}
      </View>

      <Section title="Next 24 hours">
        <OutlookSummary
          mode={ctx.mode}
          outlook={outlook}
          now={ctx.now}
          band={today?.band}
          height={140}
        />
      </Section>

      <Section>
        <Divider />
        <Row label="Schedule" detail={scheduleDetail} onPress={() => router.push('/schedule')} />
        <Divider />
      </Section>

      <PresetSheet visible={presetsOpen} onClose={() => setPresetsOpen(false)} />
      <ReadinessGuide visible={guideOpen} mode={ctx.mode} onClose={() => setGuideOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: space.sm,
    width: '100%',
    maxWidth: 576,
    alignSelf: 'center',
  },
  wordmark: { letterSpacing: -0.4 },
  headerIcons: { flexDirection: 'row' },
  demo: {
    marginTop: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
  },
  hero: { alignItems: 'center', paddingVertical: space.xl },
  heroInner: { alignItems: 'center', gap: space.md },
  heroCopy: { maxWidth: 320 },
});
