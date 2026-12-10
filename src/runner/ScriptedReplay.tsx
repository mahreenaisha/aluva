import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { lapseThreshold } from '@/core/pvtAnalyzer';
import { createTrialPlan, DEEP_TIMELINE, STANDARD_TIMELINE } from '@/core/pvtSchedule';
import { generateScriptedRun } from '@/core/scriptedRun';
import { median } from '@/core/stats';
import type { CheckContext } from '@/state/context';
import { Button, Header, Screen, Section, Sparkline, Text, radius, space, useTheme } from '@/ui';

import { finalizeSession } from './finalize';
import { openResult } from './openResult';

const REPLAY_MS = 7000;
const TRACE_POINTS = 120;

interface TickerEvent {
  tMs: number;
  text: string;
}

export function ScriptedReplay({ ctx, deep = false }: { ctx: CheckContext; deep?: boolean }) {
  const t = useTheme();
  const preset = ctx.preset!;
  const tl = deep ? DEEP_TIMELINE : STANDARD_TIMELINE;
  const total = tl.totalMs;
  const [testMs, setTestMs] = useState(0);
  const done = useRef(false);

  const { run, samples, trace, events } = useMemo(() => {
    const plan = createTrialPlan(preset.script.seed, tl);
    const scripted = generateScriptedRun(plan, preset.script);
    const trace: number[] = [];
    const s = scripted.samples;
    if (s) {
      for (let k = 0; k < TRACE_POINTS; k++) {
        const i = Math.min(s.length - 1, Math.floor((k / TRACE_POINTS) * s.length));
        trace.push(s.valid[i] ? s.ear[i]! : 0);
      }
    }
    const o = preset.script.ocular;
    const events: TickerEvent[] = [
      ...(o?.microsleepsAtMs ?? []).map((tMs) => ({
        tMs,
        text: `Microsleep: eyes closed ${o!.microsleepMs} ms`,
      })),
      ...(o?.headNodsAtMs ?? []).map((tMs) => ({ tMs, text: 'Head nod' })),
      ...scripted.run.trials
        .filter((tr) => tr.kind === 'pvt' && (tr.responseMs == null || tr.responseMs - tr.onsetMs >= lapseThreshold(preset.baselineMs)))
        .map((tr) => ({ tMs: tr.responseMs ?? tr.onsetMs + 2000, text: 'Attention lapse' })),
      ...scripted.run.falseStartTaps.map((tMs) => ({ tMs, text: 'Early tap' })),
    ].sort((a, b) => a.tMs - b.tMs);
    return { run: scripted.run, samples: scripted.samples, trace, events };
  }, [preset, tl]);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    const id = finalizeSession({
      ctx,
      timeline: tl,
      run,
      samples,
      expectedFps: preset.script.ocular?.fps ?? 30,
      baseline: { baseMs: preset.baselineMs, sessions: 3, calibrating: false },
      device: {
        model: 'Scripted replay',
        tier: samples ? 'A' : 'D',
        delegate: null,
        refreshHz: null,
        effectiveFps: preset.script.ocular?.fps ?? 0,
        downgraded: false,
      },
      source: 'scripted',
      deep,
    });
    openResult(id);
  };

  useEffect(() => {
    const started = Date.now();
    const id = setInterval(() => {
      const elapsed = Date.now() - started;
      setTestMs(Math.min(total, (elapsed / REPLAY_MS) * total));
      if (elapsed >= REPLAY_MS + 300) {
        clearInterval(id);
        finish();
      }
    }, 66);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const phase = testMs < tl.calibrationEndMs ? 'Calibrating' : testMs < tl.pvtEndMs ? 'Reaction test' : 'Corner targets';
  const answered = run.trials.filter((tr) => tr.kind === 'pvt' && tr.responseMs != null && tr.responseMs <= testMs);
  const med = median(answered.map((tr) => tr.responseMs! - tr.onsetMs));
  const cut = Math.floor((testMs / total) * TRACE_POINTS);
  const visibleTrace = trace.map((v, i) => (i <= cut ? v : null));
  const seen = events.filter((e) => e.tMs <= testMs);

  return (
    <Screen
      header={<Header title="Scripted replay" onBack={() => router.back()} />}
      footer={<Button label="Skip to result" variant="secondary" onPress={finish} />}
    >
      <View style={styles.top}>
        <Text variant="overline" tone="secondary">
          {preset.title}
        </Text>
        <Text variant="title" tabular>
          {(testMs / 1000).toFixed(1)} s
        </Text>
        <Text variant="body" tone="secondary">
          {phase}
        </Text>
        <View style={[styles.bar, { backgroundColor: t.hairline }]}>
          <View style={[styles.fill, { backgroundColor: t.primary, width: `${(testMs / total) * 100}%` }]} />
        </View>
      </View>

      {trace.length > 0 && (
        <Section title="Eye openness">
          <Sparkline values={visibleTrace} min={0} max={0.4} height={64} accessibilityLabel="Eye openness trace" />
        </Section>
      )}

      <Section title="Reaction">
        <Text variant="body" tabular>
          {answered.length} responses · median {med == null ? '–' : `${Math.round(med)} ms`}
        </Text>
      </Section>

      <Section title="Events">
        <View style={[styles.events, { backgroundColor: t.surface }]} accessibilityLiveRegion="polite">
          {seen.length === 0 ? (
            <Text variant="caption" tone="secondary">
              None so far
            </Text>
          ) : (
            seen.slice(-6).map((e) => (
              <Text key={`${e.tMs}${e.text}`} variant="label" tabular>
                {(e.tMs / 1000).toFixed(1)} s · {e.text}
              </Text>
            ))
          )}
        </View>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { gap: space.xs, paddingTop: space.lg },
  bar: { height: 3, borderRadius: radius.pill, overflow: 'hidden', marginTop: space.md },
  fill: { height: 3 },
  events: { padding: space.lg, borderRadius: radius.md, gap: space.xs, minHeight: 64 },
});
