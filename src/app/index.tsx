import { Redirect, router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { outlookHeadline, OutlookSummary } from '@/components/OutlookSummary';
import { ReadinessGuide } from '@/components/ReadinessGuide';
import { dayIndex, formatClock, formatDuration } from '@/core/clock';
import type { Outlook } from '@/core/evaluate';
import { verdictLabel, prescriptionFor } from '@/core/prescriptions';
import { sleepHours } from '@/core/scheduleDraft';
import type { LocalHours, Mode } from '@/core/types';
import { useApp } from '@/state/appStore';
import { useCheckContext, useOutlook } from '@/state/context';
import { reloadSessions, useSessions } from '@/storage/sessionStore';
import {
  BandBadge,
  Button,
  IconButton,
  Row,
  ScoreDial,
  Screen,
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
  if (outlook.assessment.score == null) {
    return mode === 'athlete'
      ? {
          title: 'Ready when you are.',
          body: 'Log recent sleep for your peak window, or start a check right away.',
        }
      : {
          title: 'Check in before you sign on.',
          body: 'Add sleep and duty legs for shift alerts, or start a check now.',
        };
  }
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
  const deepCheck = useApp((s) => s.deepCheck);
  const setMode = useApp((s) => s.setMode);
  const activatePreset = useApp((s) => s.activatePreset);
  const draft = useApp((s) => s.drafts[s.mode]);
  const ctx = useCheckContext();
  const outlook = useOutlook(ctx);
  const sessions = useSessions((s) => s.index);
  const [guideOpen, setGuideOpen] = useState(false);
  useFocusEffect(
    useCallback(() => {
      reloadSessions();
    }, []),
  );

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
    if (nights === 0 && draft.trainings.length === 0 && draft.duties.length === 0) {
      return 'No sleep logged yet · Tap to add';
    }
    const avg = nights ? draft.sleeps.reduce((a, s) => a + sleepHours(s), 0) / nights : 0;
    const parts = [
      nights === 0
        ? 'No sleep logged'
        : `${nights} sleep${nights === 1 ? '' : 's'}, avg ${formatDuration(avg)}`,
    ];
    if (ctx.mode === 'athlete') parts.push(`${draft.trainings.length} training`);
    else parts.push(`${draft.duties.length} duty leg${draft.duties.length === 1 ? '' : 's'}`);
    return parts.join(' · ');
  }, [ctx, draft]);

  if (!onboarded) return <Redirect href="/onboarding" />;

  const prompt = today ? null : uncheckedCopy(ctx.mode, outlook, ctx.now);
  const header = (
    <View style={styles.header}>
      <Text variant="heading" style={[styles.wordmark, { color: t.accent }]}>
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

      <View style={styles.body}>
        <View style={styles.hero}>
          {today ? (
            <Pressable
              onPress={() => router.push(`/result/${today.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`Today's readiness ${today.score}, ${verdictLabel(today.mode, today.band)}. Open result.`}
              style={styles.heroInner}
            >
              <ScoreDial score={today.score} size={156} caption="Readiness" />
              <BandBadge
                band={today.band}
                label={prescriptionFor(today.mode, today.band).verdict}
                size="lg"
                style={styles.badgeNest}
              />
              <Text variant="caption" tone="secondary">
                Checked at {formatClock(today.clock)}
              </Text>
            </Pressable>
          ) : (
            <View style={[styles.heroCard, { backgroundColor: t.surface }]}>
              <Text variant="heading" align="center" style={styles.heroCopy}>
                {prompt?.title}
              </Text>
              <Text variant="body" tone="secondary" align="center" style={styles.heroCopy}>
                {prompt?.body}
              </Text>
            </View>
          )}
        </View>

        <View style={[styles.card, { backgroundColor: t.bg, borderColor: t.hairline }]}>
          <Text variant="overline" tone="secondary" accessibilityRole="header">
            Next 24 hours
          </Text>
          {outlook.assessment.score == null ? (
            <Text variant="caption" tone="secondary">
              Add recent sleep in Schedule to forecast your next 24 hours.
            </Text>
          ) : (
            <OutlookSummary
              mode={ctx.mode}
              outlook={outlook}
              now={ctx.now}
              band={today?.band}
              height={112}
              showHeadline={Boolean(today)}
            />
          )}
        </View>

        <View style={[styles.scheduleCard, { backgroundColor: t.bg, borderColor: t.hairline }]}>
          <Row label="Schedule" detail={scheduleDetail} onPress={() => router.push('/schedule')} />
        </View>
      </View>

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
    marginTop: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
  },
  body: { gap: space.md, paddingBottom: space.md },
  hero: { alignItems: 'center', paddingTop: space.md, paddingBottom: space.xs },
  heroInner: { alignItems: 'center', gap: space.xs },
  badgeNest: { marginTop: -space.xs },
  heroCard: {
    width: '100%',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.lg,
    paddingVertical: space.lg,
    borderRadius: radius.md,
  },
  heroCopy: { maxWidth: 320 },
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    padding: space.md,
    gap: space.sm,
  },
  scheduleCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    overflow: 'hidden',
  },
});
