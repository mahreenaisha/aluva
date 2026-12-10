import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

import { splitGlossary, type TermId } from '@/components/glossary';
import { OutlookSummary } from '@/components/OutlookSummary';
import { Term, TermTips } from '@/components/Term';
import { scheduleOutlook } from '@/core/evaluate';
import { prescriptionFor, verdictLabel } from '@/core/prescriptions';
import { lapseThreshold } from '@/core/pvtAnalyzer';
import type { Band, FusionResult } from '@/core/types';
import { useRealNow } from '@/state/context';
import { loadSession, reloadSessions, type SessionDetail } from '@/storage/sessionStore';
import {
  BandBadge,
  Button,
  Divider,
  Header,
  IconButton,
  Row,
  ScoreDial,
  Screen,
  Section,
  Text,
  radius,
  space,
  useTheme,
} from '@/ui';
import { formatMs, formatPct, formatSessionDate } from '@/ui/format';
import { TIERS } from '@/vision/deviceTier';

function notesFor(f: FusionResult, s: SessionDetail): string[] {
  const notes: string[] = [];
  const forced = !f.athleteGuarded;
  if (f.overrides.includes('microsleep')) {
    const n = s.ocular?.microsleeps ?? 1;
    notes.push(
      forced
        ? `${n} microsleep${n === 1 ? '' : 's'} detected (eyes closed 500 ms or longer). Hard override to Red.`
        : `${n} long eye closure. Other checks did not agree, so this was not forced to Red.`,
    );
  }
  if (f.overrides.includes('perclos')) {
    notes.push(
      forced
        ? `Eyes closed ${formatPct(s.ocular?.perclos)} of the time (PERCLOS). Hard override to Red.`
        : `Eyes were closed ${formatPct(s.ocular?.perclos)} of the time. Other checks did not agree, so this was not forced to Red.`,
    );
  }
  if (f.overrides.includes('lapses')) {
    notes.push(
      forced
        ? `${s.pvt.lapses} attention lapses. Hard override to Red.`
        : `${s.pvt.lapses} attention lapses. Other checks did not agree, so this was not forced to Red.`,
    );
  }
  if (f.overrides.includes('liveness')) {
    notes.push(
      'Liveness check failed (no natural blinks or eyes did not follow targets). Hard override to Red.',
    );
  }
  if (f.overrides.includes('identity')) {
    notes.push('Face geometry did not match the enrolled user. Hard override to Red.');
  }
  if (f.dutyCapped) {
    notes.push(
      f.dutyCapReason === 'liveness'
        ? 'Corner target eye-tracking was incomplete, so liveness could not be verified. Capped at Caution.'
        : 'Not enough camera evidence for Fit. Capped at Caution.',
    );
  }
  return notes;
}

function identityLabel(status: FusionResult['identityStatus']): string {
  if (status === 'enrolled') return 'Enrolled';
  if (status === 'matched') return 'Matched';
  if (status === 'mismatch') return 'Mismatch';
  return 'Not checked';
}

function weightNote(s: SessionDetail, base: string): string {
  const adequacy = s.fusion.pvtAdequacy ?? 1;
  if (adequacy >= 1) return base;
  return `${base} Reaction time was down-weighted to ${Math.round(adequacy * 100)}% of its usual share because there were too few usable taps.`;
}

function Quiet({ children }: { children: string }) {
  return (
    <Text variant="caption" tone="secondary">
      {children}
    </Text>
  );
}

function Detail({ children }: { children: ReactNode }) {
  return <View style={styles.detail}>{children}</View>;
}

function TermLabel({
  id,
  children,
  tone = 'primary',
}: {
  id: TermId;
  children?: string;
  tone?: 'primary' | 'secondary';
}) {
  return (
    <Term id={id} variant="body" tone={tone}>
      {children}
    </Term>
  );
}

function ExplainedNote({
  text,
  tone,
  variant = 'label',
}: {
  text: string;
  tone: Band | 'secondary';
  variant?: 'label' | 'caption';
}) {
  return (
    <Text variant={variant} tone={tone}>
      {splitGlossary(text).map((part, index) =>
        part.id ? (
          <Term key={`${part.id}-${index}`} id={part.id} inline variant={variant} tone={tone}>
            {part.text}
          </Term>
        ) : (
          part.text
        ),
      )}
    </Text>
  );
}

function confidenceNote(s: SessionDetail): string {
  const o = s.ocular;
  if (s.fusion.subScores.schedule == null) {
    if (!o || !s.fusion.cameraTrusted) {
      return weightNote(s, 'No sleep logged. Weighted 100% reaction time.');
    }
    return weightNote(
      s,
      `No sleep logged. Camera confidence ${formatPct(o.wCam)}. Weighted reaction time and eyes.`,
    );
  }
  if (!o) return weightNote(s, 'Camera not used. Weighted 45% schedule, 55% reaction time.');
  if (!s.fusion.cameraTrusted) {
    const why = s.fusion.overrides.includes('identity')
      ? 'face profile did not match'
      : o.liveness === 'failed'
        ? 'liveness check failed'
        : `camera confidence ${formatPct(o.wCam)}`;
    return weightNote(s, `Eye data not used (${why}). Weighted 45% schedule, 55% reaction time.`);
  }
  return weightNote(
    s,
    `Camera confidence ${formatPct(o.wCam)}. Weighted 35% schedule, 35% reaction, 30% eyes.`,
  );
}

function sessionId(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export default function Result() {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const realNow = useRealNow();
  const id = sessionId(useLocalSearchParams<{ id?: string | string[] }>().id);
  const [session, setSession] = useState<SessionDetail | null>(() => (id ? loadSession(id) : null));
  useFocusEffect(
    useCallback(() => {
      reloadSessions();
      setSession(id ? loadSession(id) : null);
    }, [id]),
  );
  const outlook = useMemo(
    () => (session ? scheduleOutlook(session.mode, session.schedule, session.clock) : null),
    [session],
  );
  const [showTelemetry, setShowTelemetry] = useState(false);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (!session || !outlook) {
    return (
      <Screen header={<Header title="Result" onBack={close} />}>
        <Text variant="body" tone="secondary" style={styles.missing}>
          This session is no longer stored.
        </Text>
      </Screen>
    );
  }

  const f = session.fusion;
  const rx = prescriptionFor(session.mode, f.band);
  const notes = notesFor(f, session);
  const p = session.pvt;
  const o = session.ocular;
  const dial = Math.min(240, width * 0.58);

  return (
    <TermTips>
      <Screen
        header={
          <Header
            title={session.presetId ? 'Demo result' : formatSessionDate(session.clock, realNow)}
            right={<IconButton icon="close" label="Close" onPress={close} />}
          />
        }
        footer={
          <>
            {f.band === 'AMBER' && !session.deep && (
              <Button
                label="3-minute retest"
                onPress={() =>
                  router.replace({ pathname: '/check/precheck', params: { deep: '1' } })
                }
                accessibilityHint="A longer test for a more confident verdict"
              />
            )}
            <Button
              label="Done"
              variant={f.band === 'AMBER' && !session.deep ? 'ghost' : 'primary'}
              onPress={close}
            />
          </>
        }
      >
        <View style={styles.hero}>
          <ScoreDial
            score={f.score}
            size={dial}
            caption={session.mode === 'duty' ? verdictLabel(session.mode, f.band) : 'Readiness'}
          />
          <BandBadge band={f.band} label={rx.verdict} size="lg" />
          <Text variant="body" align="center" style={styles.headline}>
            {rx.headline}
          </Text>
          {(session.source === 'scripted' || session.deep) && (
            <Text variant="caption" tone="tertiary">
              {[
                session.source === 'scripted' && 'Scripted demo replay',
                session.deep && '3-minute check',
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          )}
        </View>

        {notes.length > 0 && (
          <View style={[styles.notes, { backgroundColor: t.bandTint[f.band] }]}>
            {notes.map((n) => (
              <ExplainedNote key={n} text={n} tone={f.band} />
            ))}
          </View>
        )}

        <Section title="What to do">
          {rx.actions.map((a) => (
            <View key={a} style={styles.action}>
              <Text variant="body" tone="tertiary">
                —
              </Text>
              <Text variant="body" style={styles.flex}>
                {a}
              </Text>
            </View>
          ))}
        </Section>

        <Section title="Breakdown">
          <Divider />
          <Row
            label="Schedule"
            detail={
              f.subScores.schedule == null ? (
                'No sleep logged'
              ) : (
                <Detail>
                  <Term id="sleepPressure">Sleep pressure</Term>
                  <Quiet>, </Quiet>
                  <Term id="bodyClock">body clock</Term>
                  <Quiet>, </Quiet>
                  <Term id="sleepDebt">sleep debt</Term>
                </Detail>
              )
            }
            value={f.subScores.schedule == null ? '—' : String(f.subScores.schedule)}
          />
          <Divider />
          <Row
            label="Reaction"
            detail={
              <Detail>
                <Quiet>{`Median ${formatMs(p.medianRtMs)} · ${p.lapses} `}</Quiet>
                <Term id="lapse">{p.lapses === 1 ? 'lapse' : 'lapses'}</Term>
                <Quiet>{` · ${p.falseStarts} `}</Quiet>
                <Term id="earlyTap">{p.falseStarts === 1 ? 'early tap' : 'early taps'}</Term>
              </Detail>
            }
            value={String(Math.round(f.subScores.pvt))}
          />
          <Divider />
          <Row
            label="Eyes"
            detail={
              o ? (
                <Detail>
                  <Term id="perclos" />
                  <Quiet>{` ${formatPct(o.perclos, 1)} · ${o.microsleeps} `}</Quiet>
                  <Term id="microsleep">{o.microsleeps === 1 ? 'microsleep' : 'microsleeps'}</Term>
                  <Quiet>{` · ${o.headNods} `}</Quiet>
                  <Term id="nod">{o.headNods === 1 ? 'nod' : 'nods'}</Term>
                </Detail>
              ) : (
                'Camera not used'
              )
            }
            value={f.subScores.ocular == null ? '–' : String(Math.round(f.subScores.ocular))}
            tone={f.cameraTrusted ? 'primary' : 'secondary'}
          />
          <Divider />
          <View style={styles.confidence}>
            <ExplainedNote text={confidenceNote(session)} tone="secondary" variant="caption" />
          </View>
        </Section>

        <Section title="Next 24 hours">
          {outlook.assessment.score == null ? (
            <Text variant="body" tone="secondary">
              Log sleep to see a schedule score.
            </Text>
          ) : (
            <OutlookSummary mode={session.mode} outlook={outlook} now={session.clock} band={f.band} />
          )}
        </Section>

        <Section>
          <Pressable
            onPress={() => setShowTelemetry((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: showTelemetry }}
            style={styles.toggle}
          >
            <Text variant="label">{showTelemetry ? 'Hide telemetry' : 'Show telemetry'}</Text>
          </Pressable>
          {showTelemetry && (
            <View>
              <Divider />
              <Row label="Check length" value={session.deep ? '3 minutes' : '60 seconds'} />
              <Row
                label="Valid trials"
                labelNode={<TermLabel id="validTrials">Valid trials</TermLabel>}
                value={String(p.validTrials)}
              />
              <Row
                label="Median / mean RT"
                labelNode={<TermLabel id="reactionTime">Median / mean RT</TermLabel>}
                value={`${formatMs(p.medianRtMs)} / ${formatMs(p.meanRtMs)}`}
              />
              <Row
                label="Baseline"
                labelNode={<TermLabel id="baseline">Baseline</TermLabel>}
                detail={
                  session.baseline.calibrating
                    ? `Calibrating, ${session.baseline.sessions} of 3 sessions`
                    : `${session.baseline.sessions} sessions, 7 days`
                }
                value={formatMs(p.baseMs)}
              />
              <Row
                label="Slowing vs baseline"
                labelNode={<TermLabel id="slowing">Slowing vs baseline</TermLabel>}
                value={`${p.deltaRtMs >= 0 ? '+' : ''}${Math.round(p.deltaRtMs)} ms`}
              />
              <Row
                label="Lapse threshold"
                labelNode={<TermLabel id="lapseThreshold">Lapse threshold</TermLabel>}
                value={formatMs(lapseThreshold(p.baseMs))}
              />
              <Row
                label="Lapses / early taps"
                labelNode={
                  <Detail>
                    <TermLabel id="lapse">Lapses</TermLabel>
                    <Text variant="body"> / </Text>
                    <TermLabel id="earlyTap">early taps</TermLabel>
                  </Detail>
                }
                value={`${p.lapses} / ${p.falseStarts}`}
              />
              <Row
                label="Go/No-Go errors"
                labelNode={<TermLabel id="goNoGo">Go/No-Go errors</TermLabel>}
                detail="Taps on hollow rings / missed filled dots"
                value={`${p.commissions} / ${p.omissions}`}
              />
              {o && (
                <>
                  <Divider />
                  <Row
                    label="Camera frames"
                    labelNode={<TermLabel id="cameraFrames">Camera frames</TermLabel>}
                    detail={`${o.validFrames} valid of ${o.totalFrames}, ${o.expectedFrames} expected`}
                    value={formatPct(o.wCam)}
                  />
                  <Row
                    label="PERCLOS"
                    labelNode={<TermLabel id="perclos" />}
                    value={formatPct(o.perclos, 1)}
                  />
                  <Row
                    label="Blinks"
                    labelNode={<TermLabel id="blinks">Blinks</TermLabel>}
                    detail={`${o.sluggishBlinks} slow (300 ms or longer)`}
                    value={`${o.blinks} · ${formatMs(o.meanBlinkMs)}`}
                  />
                  <Row
                    label="Microsleeps"
                    labelNode={<TermLabel id="microsleep">Microsleeps</TermLabel>}
                    value={String(o.microsleeps)}
                  />
                  <Row
                    label="Head nods"
                    labelNode={<TermLabel id="nod">Head nods</TermLabel>}
                    value={String(o.headNods)}
                  />
                  <Row
                    label="Gaze-shift latency"
                    labelNode={<TermLabel id="gaze">Gaze-shift latency</TermLabel>}
                    detail="Informational"
                    value={formatMs(o.gazeLatencyMs)}
                  />
                  <Row
                    label="Liveness"
                    labelNode={<TermLabel id="liveness">Liveness</TermLabel>}
                    detail={o.livenessReason}
                    value={
                      o.liveness === 'passed'
                        ? 'Passed'
                        : o.liveness === 'failed'
                          ? 'Failed'
                          : 'Not checked'
                    }
                  />
                  <Row
                    label="Identity"
                    labelNode={<TermLabel id="identity">Identity</TermLabel>}
                    value={identityLabel(f.identityStatus)}
                  />
                </>
              )}
              <Divider />
              <Row
                label="Device"
                detail={`${session.device.model}${session.device.refreshHz ? ` · ${Math.round(session.device.refreshHz)} Hz` : ''}`}
                value={`Tier ${session.device.tier}`}
              />
              {o && (
                <Row
                  label="Tracking"
                  detail={
                    session.device.downgraded
                      ? 'Stepped down during the test to keep up'
                      : TIERS[session.device.tier].label
                  }
                  value={`${Math.round(session.device.effectiveFps)} fps${session.device.delegate ? ` · ${session.device.delegate.toUpperCase()}` : ''}`}
                />
              )}
            </View>
          )}
        </Section>
      </Screen>
    </TermTips>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  missing: { paddingTop: space.xl },
  hero: { alignItems: 'center', gap: space.md, paddingTop: space.md, paddingBottom: space.sm },
  headline: { maxWidth: 380 },
  notes: { gap: space.sm, padding: space.lg, borderRadius: radius.md, marginTop: space.lg },
  action: { flexDirection: 'row', gap: space.md, paddingVertical: space.xs },
  confidence: { paddingTop: space.md },
  toggle: { minHeight: 48, justifyContent: 'center' },
  detail: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});
