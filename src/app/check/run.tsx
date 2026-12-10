import * as Haptics from 'expo-haptics';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, useCameraPermission } from 'react-native-vision-camera';

import { createTrialPlan, DEEP_TIMELINE, STANDARD_TIMELINE } from '@/core/pvtSchedule';
import type { RunRecord } from '@/core/types';
import { finalizeSession } from '@/runner/finalize';
import { FramingOverlay } from '@/runner/FramingOverlay';
import { Hud } from '@/runner/Hud';
import { openResult } from '@/runner/openResult';
import { ScriptedReplay } from '@/runner/ScriptedReplay';
import { SaccadeLayer, StimulusLayer } from '@/runner/StimulusLayer';
import { useOcularSession } from '@/runner/useOcularSession';
import { useTestEnvironment } from '@/runner/useTestEnvironment';
import { PHASE, useTestMachine, type PhaseCode } from '@/runner/useTestMachine';
import { useApp } from '@/state/appStore';
import { useCheckContext, type CheckContext } from '@/state/context';
import { deviceKey, getBaseline } from '@/storage/baselineStore';
import { Button, Icon, Screen, Text, layout, space } from '@/ui';
import { TIERS } from '@/vision/deviceTier';

const INK = '#0D0D0D';
const MUTED = '#8E8E93';
const PAPER = '#FFFFFF';
const TEXT_SCALE = 1.3;

type UiPhase = 'framing' | 'ready' | 'calibrating' | 'pvt' | 'gonogo' | 'scoring' | 'aborted';
const RUNNING: readonly UiPhase[] = ['calibrating', 'pvt', 'gonogo'];
const PHASE_UI: Partial<Record<PhaseCode, UiPhase>> = {
  [PHASE.CALIBRATING]: 'calibrating',
  [PHASE.PVT]: 'pvt',
  [PHASE.GONOGO]: 'gonogo',
};

function param(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function Run() {
  const params = useLocalSearchParams<{
    camera?: string | string[];
    deep?: string | string[];
    scripted?: string | string[];
    entry?: string | string[];
  }>();
  return (
    <RunEntry
      key={param(params.entry) ?? 'run'}
      camera={param(params.camera)}
      deep={param(params.deep)}
      scripted={param(params.scripted)}
    />
  );
}

function RunEntry({
  camera,
  deep,
  scripted,
}: {
  camera?: string;
  deep?: string;
  scripted?: string;
}) {
  const live = useCheckContext();
  const [ctx] = useState(live);

  if (scripted === '1') {
    return ctx.preset ? <ScriptedReplay ctx={ctx} deep={deep === '1'} /> : <Redirect href="/" />;
  }
  return <LiveRun ctx={ctx} camera={camera === '1'} deep={deep === '1'} />;
}

function LiveRun({ ctx, camera, deep }: { ctx: CheckContext; camera: boolean; deep: boolean }) {
  const timeline = deep ? DEEP_TIMELINE : STANDARD_TIMELINE;
  const [plan] = useState(() => createTrialPlan(Date.now() & 0x7fffffff, timeline));
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const showHud = useApp((s) => s.showHud);
  const { hasPermission } = useCameraPermission();

  const [cameraWanted, setCameraWanted] = useState(camera && hasPermission);
  const ocular = useOcularSession(cameraWanted, timeline.totalMs);
  const [requestedPhase, setPhase] = useState<UiPhase>(ocular.cameraOn ? 'framing' : 'ready');
  const [countdown, setCountdown] = useState(0);
  const [lastRt, setLastRt] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [appActive, setAppActive] = useState(true);
  const phaseRef = useRef(requestedPhase);
  const go = useCallback((p: UiPhase) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);
  const phase: UiPhase = requestedPhase === 'framing' && !ocular.cameraOn ? 'ready' : requestedPhase;

  useEffect(() => {
    if (phase !== 'calibrating') return;
    const id = setInterval(() => setCountdown((c) => Math.max(1, c - 1)), 1000);
    return () => clearInterval(id);
  }, [phase]);

  const feedbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scored = useRef(false);
  useEffect(() => () => {
    if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
  }, []);

  const score = useCallback(
    (run: RunRecord, refreshHz: number | null) => {
      const c = ocular.collect();
      const deviceTier = useApp.getState().benchmark?.tier ?? 'A';
      const id = finalizeSession({
        ctx,
        timeline,
        run,
        samples: c.samples,
        expectedFps: c.expectedFps,
        baseline: getBaseline(deviceTier),
        device: {
          model: deviceKey,
          tier: c.tier,
          delegate: c.delegate,
          refreshHz,
          effectiveFps: c.expectedFps,
          downgraded: c.downgraded,
        },
        source: 'live',
        deep,
        faceSigs: c.faceSigs,
      });
      openResult(id);
    },
    [ctx, deep, ocular, timeline],
  );

  const machine = useTestMachine(plan, {
    onStart: (t0) => ocular.beginRecording(t0),
    onPhase: (p) => {
      const ui = PHASE_UI[p];
      if (ui && phaseRef.current !== 'aborted') go(ui);
    },
    onResponse: (rt, kind) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
      if (kind !== 'pvt') return;
      setLastRt(rt);
      setFeedback(`${Math.round(rt)} ms`);
      if (feedbackTimer.current) clearTimeout(feedbackTimer.current);
      feedbackTimer.current = setTimeout(() => setFeedback(null), 600);
    },
    onFinish: ({ run, refreshHz }) => {
      if (phaseRef.current === 'aborted' || scored.current) return;
      scored.current = true;
      ocular.stopRecording();
      go('scoring');
      // Let the last camera sample land, then save before leaving this screen.
      setTimeout(() => score(run, refreshHz), 32);
    },
  });

  const running = RUNNING.includes(phase);
  useTestEnvironment(running || phase === 'framing' || phase === 'ready');

  const abort = useCallback(() => {
    machine.stop(true);
    ocular.stopRecording();
    go('aborted');
  }, [go, machine, ocular]);

  const close = useCallback(() => {
    if (RUNNING.includes(phaseRef.current)) machine.stop(true);
    ocular.stopRecording();
    router.back();
  }, [machine, ocular]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      setAppActive(s === 'active');
      if (s !== 'active' && RUNNING.includes(phaseRef.current)) abort();
    });
    return () => sub.remove();
  }, [abort]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (phaseRef.current === 'scoring') return true;
      close();
      return true;
    });
    return () => sub.remove();
  }, [close]);

  const start = useCallback(() => {
    setCountdown(Math.ceil(timeline.calibrationEndMs / 1000));
    go('calibrating');
    machine.start();
  }, [go, machine, timeline.calibrationEndMs]);

  const progressStyle = useAnimatedStyle(() => ({ width: `${machine.progress.get() * 100}%` }));

  if (phase === 'aborted') {
    return (
      <Screen
        footer={
          <>
            <Button
              label="Try again"
              onPress={() => router.replace({ pathname: '/check/precheck', params: { deep: deep ? '1' : '0' } })}
            />
            <Button label="Home" variant="ghost" onPress={() => router.replace('/')} />
          </>
        }
      >
        <View style={styles.message}>
          <Text variant="title">Check interrupted</Text>
          <Text variant="body" tone="secondary">
            The check stops if you leave the app, so a partial result is never mistaken for a full
            one. Nothing was saved.
          </Text>
        </View>
      </Screen>
    );
  }

  const short = Math.min(width, height);
  const cameraLive = ocular.cameraOn && (phase === 'framing' || running);
  const safe = { top: insets.top + 8, bottom: insets.bottom + 8, left: insets.left + 8, right: insets.right + 8 };

  return (
    <View style={[styles.root, { backgroundColor: phase === 'framing' ? '#000' : PAPER }]}>
      {cameraLive && (
        <Camera
          style={StyleSheet.absoluteFill}
          device="front"
          isActive={appActive}
          outputs={[ocular.frameOutput]}
          constraints={[{ fps: TIERS[ocular.tier].fps }, { resolutionBias: ocular.frameOutput }]}
          onError={() => {
            if (phaseRef.current === 'framing') setCameraWanted(false);
          }}
        />
      )}

      {phase === 'framing' && (
        <FramingOverlay
          framing={ocular.framing}
          onStart={start}
          onSkipCamera={() => setCameraWanted(false)}
          onClose={close}
        />
      )}

      {(running || phase === 'ready') && (
        <>
          <GestureDetector gesture={machine.gesture}>
            <View style={[StyleSheet.absoluteFill, { backgroundColor: PAPER }]} accessible={false}>
              <View style={[styles.progressTrack, { marginTop: insets.top }]}>
                <Animated.View style={[styles.progressFill, progressStyle]} />
              </View>

              <View style={[styles.instruction, { top: insets.top + 56 }]} pointerEvents="none">
                <Text variant="bodyStrong" style={styles.ink} align="center" maxFontSizeMultiplier={TEXT_SCALE}>
                  {phase === 'ready'
                    ? 'Hold the phone steady at eye level.'
                    : phase === 'calibrating'
                      ? 'Look at the centre of the screen.'
                      : phase === 'pvt'
                        ? 'Tap the moment the dot appears.'
                        : 'Look at each target. Tap filled dots, skip rings.'}
                </Text>
                {phase === 'calibrating' && (
                  <Text variant="caption" style={styles.muted} align="center" maxFontSizeMultiplier={TEXT_SCALE}>
                    Starting in {countdown}
                  </Text>
                )}
              </View>

              <StimulusLayer stimOnset={machine.stimOnset} size={short * 0.2} color={INK} />
              <SaccadeLayer
                targetOn={machine.targetOn}
                targetX={machine.targetX}
                targetY={machine.targetY}
                targetNoGo={machine.targetNoGo}
                width={width}
                height={height}
                inset={safe}
                size={Math.max(layout.minTouch + 8, short * 0.15)}
                color={INK}
              />

              {feedback && phase === 'pvt' && (
                <View style={[StyleSheet.absoluteFill, styles.feedbackWrap]} pointerEvents="none">
                  <Text variant="label" tabular style={styles.muted} maxFontSizeMultiplier={TEXT_SCALE}>
                    {feedback}
                  </Text>
                </View>
              )}

              {phase === 'ready' && (
                <View style={[styles.readyFooter, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
                  <View style={styles.readyInner}>
                    <Text variant="caption" style={styles.muted} align="center" maxFontSizeMultiplier={TEXT_SCALE}>
                      Camera off. Scoring uses reaction time and schedule.
                    </Text>
                    <Button label="Start check" onPress={start} palette="light" />
                  </View>
                </View>
              )}

              {running && showHud && (
                <View style={[styles.hud, { paddingBottom: insets.bottom }]} pointerEvents="none">
                  <Hud snapshot={ocular.cameraOn ? ocular.hudSnapshot : null} lastRt={lastRt} width={width} />
                </View>
              )}
            </View>
          </GestureDetector>

          <Pressable
            onPress={close}
            accessibilityRole="button"
            accessibilityLabel="Stop check"
            hitSlop={8}
            style={[styles.close, { top: insets.top + 8, left: insets.left + 8 }]}
          >
            <Icon name="close" color={MUTED} size={20} />
          </Pressable>
        </>
      )}

      {phase === 'scoring' && (
        <View style={[StyleSheet.absoluteFill, styles.scoring, { backgroundColor: PAPER }]}>
          <ActivityIndicator color={INK} />
          <Text variant="body" style={styles.ink}>
            Scoring…
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  ink: { color: INK },
  muted: { color: MUTED },
  progressTrack: { height: 3, backgroundColor: '#EEEEF0' },
  progressFill: { height: 3, backgroundColor: INK },
  instruction: { position: 'absolute', left: space.xl, right: space.xl, gap: space.xs },
  feedbackWrap: { alignItems: 'center', justifyContent: 'center', paddingTop: 220 },
  readyFooter: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  readyInner: { width: '100%', maxWidth: layout.maxContentWidth, paddingHorizontal: layout.gutter, gap: space.md },
  hud: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  close: {
    position: 'absolute',
    width: layout.minTouch,
    height: layout.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoring: { alignItems: 'center', justifyContent: 'center', gap: space.md },
  message: { gap: space.lg, paddingTop: space.xxxl },
});
