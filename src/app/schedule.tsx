import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import { dayIndex, formatClock, formatDuration, fromLocalHours } from '@/core/clock';
import {
  clampHourForDay,
  dayLabel,
  dayTurnTemplate,
  defaultNewDuty,
  defaultNewSleep,
  defaultNewTraining,
  dutyHours,
  emptyDraft,
  entryDayOffset,
  entryEndHour,
  entryLockState,
  materializeDraft,
  maxTodayHour,
  nightTurnTemplate,
  sleepHours,
  stampEntry,
  type DutyDraft,
  type LockReason,
  type ScheduleDraft,
  type SleepDraft,
  type TrainingDraft,
} from '@/core/scheduleDraft';
import type { Band, LocalHours, Mode, Schedule } from '@/core/types';
import { useApp } from '@/state/appStore';
import { useCheckContext, useOutlook } from '@/state/context';
import {
  BandBadge,
  Button,
  Divider,
  Header,
  Icon,
  Screen,
  Section,
  Slider,
  Stepper,
  Text,
  TimeField,
  radius,
  space,
  useTheme,
} from '@/ui';
import { Sheet } from '@/ui/components/Sheet';

type ModalState =
  | { kind: 'sleep'; index: number | null; draft: SleepDraft; remainingEdits: number }
  | { kind: 'training'; index: number | null; draft: TrainingDraft; remainingEdits: number }
  | { kind: 'duty'; index: number | null; draft: DutyDraft; remainingEdits: number };

function bandForScore(score: number): Band {
  return score >= 75 ? 'GREEN' : score >= 50 ? 'AMBER' : 'RED';
}

function lockCaption(
  locked: boolean,
  reason: LockReason | null,
  remainingEdits: number,
  isFutureDuty: boolean,
): string {
  if (locked) return reason === 'edits' ? 'Locked · 2-edit limit reached' : 'Locked · older than 24 h';
  if (isFutureDuty) return 'Upcoming · editable';
  return remainingEdits === 1 ? '1 edit left' : 'Editable · 24 h window';
}

function sleepHeadline(s: SleepDraft, today: number): string {
  const offset = entryDayOffset(s, today);
  return `${dayLabel(offset)} · ${formatClock(s.bed)} → ${formatClock(s.wake)}`;
}

function sleepDetail(
  s: SleepDraft,
  today: number,
  locked: boolean,
  reason: LockReason | null,
  remainingEdits: number,
): string {
  const offset = entryDayOffset(s, today);
  const startDay = s.bed > s.wake ? `${dayLabel(offset - 1)} ${formatClock(s.bed)}` : `${dayLabel(offset)} ${formatClock(s.bed)}`;
  const span = `${startDay} → ${dayLabel(offset)} ${formatClock(s.wake)}`;
  return `${span} · ${lockCaption(locked, reason, remainingEdits, false)}`;
}

function Timeline72h({
  schedule,
  now,
  score,
  reservoir,
  sleep72h,
  mode,
}: {
  schedule: Schedule;
  now: LocalHours;
  score: number | null;
  reservoir: number;
  sleep72h: number;
  mode: Mode;
}) {
  const t = useTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const band = score == null ? null : bandForScore(score);
  const winStart = now - 72;
  const xFor = (h: number) => Math.max(0, Math.min(trackWidth, ((h - winStart) / 72) * trackWidth));

  const trackH = 16;
  const tickHours = [now - 48, now - 24];

  const renderTrackBase = () => (
    <>
      <Rect x={0} y={3} width={trackWidth} height={10} rx={5} fill={t.hairline} opacity={0.55} />
      {tickHours.map((th) => {
        const x = xFor(th);
        return <Line key={th} x1={x} y1={1} x2={x} y2={15} stroke={t.hairline} strokeWidth={1} />;
      })}
      <Line x1={trackWidth - 1} y1={1} x2={trackWidth - 1} y2={15} stroke={t.textSecondary} strokeWidth={1.2} />
    </>
  );

  return (
    <View style={[styles.summaryCard, { backgroundColor: t.surface }]}>
      <View style={styles.summaryTop}>
        <View style={styles.summaryStats}>
          <Text variant="caption" tone="secondary">
            Schedule score
          </Text>
          <View style={styles.scoreRow}>
            <Text
              variant="heading"
              tabular
              accessibilityLabel={score == null ? 'No schedule score yet' : `Schedule score ${Math.round(score)}`}
            >
              {score == null ? '—' : Math.round(score)}
            </Text>
            {band != null && (
              <BandBadge band={band} label={band === 'GREEN' ? 'Good' : band === 'AMBER' ? 'Moderate' : 'Low'} />
            )}
          </View>
          {score == null && (
            <Text variant="caption" tone="secondary">
              Log sleep to see a schedule score
            </Text>
          )}
        </View>
        {score != null && (
          <View style={styles.summaryRight}>
            <Text variant="caption" tone="secondary" align="right">
              Sleep battery {Math.round(reservoir)}%
            </Text>
            <Text variant="caption" tone="secondary" align="right" tabular>
              Sleep 72h · {formatDuration(sleep72h)}
            </Text>
          </View>
        )}
      </View>

      <View
        style={styles.timelineWrap}
        accessible
        accessibilityLabel={`72 hour timeline, ${formatDuration(sleep72h)} sleep logged`}
      >
        <View style={styles.timelineRow}>
          <Text variant="caption" tone="secondary" style={styles.trackLabel}>
            Sleep
          </Text>
          <View style={styles.flex} onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}>
            {trackWidth > 0 && (
              <Svg width={trackWidth} height={trackH}>
                {renderTrackBase()}
                {schedule.sleeps.map((s, idx) => {
                  const x1 = xFor(Math.max(winStart, s.start));
                  const x2 = xFor(Math.min(now, s.end));
                  if (x2 <= x1) return null;
                  return (
                    <Rect
                      key={`sl-${idx}`}
                      x={x1}
                      y={3}
                      width={Math.max(4, x2 - x1)}
                      height={10}
                      rx={4}
                      fill={t.accent}
                    />
                  );
                })}
              </Svg>
            )}
          </View>
        </View>

        <View style={styles.timelineRow}>
          <Text variant="caption" tone="secondary" style={styles.trackLabel}>
            {mode === 'athlete' ? 'Training' : 'Duty'}
          </Text>
          <View style={styles.flex}>
            {trackWidth > 0 && (
              <Svg width={trackWidth} height={trackH}>
                {renderTrackBase()}
                {mode === 'athlete' &&
                  schedule.trainings.map((tr, idx) => {
                    const start = tr.at;
                    const end = tr.at + tr.durationMin / 60;
                    if (end <= winStart || start >= now) return null;
                    const x1 = xFor(Math.max(winStart, start));
                    const x2 = xFor(Math.min(now, end));
                    return (
                      <Rect
                        key={`tr-${idx}`}
                        x={Math.min(trackWidth - 6, x1)}
                        y={2}
                        width={Math.max(6, x2 - x1)}
                        height={12}
                        rx={3}
                        fill={t.primary}
                      />
                    );
                  })}
                {mode === 'duty' &&
                  schedule.duties.map((d, idx) => {
                    const x1 = xFor(Math.max(winStart, d.signOn));
                    const x2 = xFor(Math.min(now, d.signOff));
                    if (x2 <= x1) return null;
                    return (
                      <Rect
                        key={`du-${idx}`}
                        x={x1}
                        y={3}
                        width={Math.max(4, x2 - x1)}
                        height={10}
                        rx={4}
                        fill={t.primary}
                      />
                    );
                  })}
              </Svg>
            )}
          </View>
        </View>

        <View style={styles.timelineRow}>
          <View style={styles.trackLabel} />
          <View style={[styles.flex, styles.timelineLabels]}>
            <Text variant="caption" tone="tertiary">
              72h ago
            </Text>
            <Text variant="caption" tone="tertiary">
              48h
            </Text>
            <Text variant="caption" tone="tertiary">
              24h
            </Text>
            <Text variant="caption" tone="secondary">
              Now
            </Text>
          </View>
        </View>
      </View>
    </View>
  );
}

function EntryCard({
  title,
  subtitle,
  badge,
  locked,
  onPress,
  onLockedPress,
}: {
  title: string;
  subtitle: string;
  badge: string;
  locked: boolean;
  onPress: () => void;
  onLockedPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      onPress={locked ? onLockedPress : onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${badge}. ${subtitle}`}
      style={({ pressed }) => [
        styles.entryRow,
        pressed && { backgroundColor: t.surface },
      ]}
    >
      <View style={styles.entryText}>
        <Text variant="bodyStrong" tone={locked ? 'secondary' : 'primary'}>
          {title}
        </Text>
        <Text variant="caption" tone={locked ? 'tertiary' : 'secondary'}>
          {subtitle}
        </Text>
      </View>
      <View style={styles.entryRight}>
        <Text variant="label" tone={locked ? 'tertiary' : 'secondary'} tabular>
          {badge}
        </Text>
        <Icon
          name={locked ? 'lock' : 'chevron-right'}
          size={16}
          color={locked ? t.textTertiary : t.textSecondary}
        />
      </View>
    </Pressable>
  );
}

function replaceAt<T>(list: readonly T[], i: number, value: T): T[] {
  return list.map((v, j) => (j === i ? value : v));
}

export default function ScheduleScreen() {
  const mode = useApp((s) => s.mode);
  const demoMode = useApp((s) => s.demoMode);
  const draft = useApp((s) => s.drafts[s.mode]);
  const setDraft = useApp((s) => s.setDraft);
  const activatePreset = useApp((s) => s.activatePreset);
  const ctx = useCheckContext();
  const outlook = useOutlook(ctx);
  const [modal, setModal] = useState<ModalState | null>(null);

  const now = ctx.now;
  const nowMs = useMemo(() => fromLocalHours(now).getTime(), [now]);
  const today = dayIndex(now);
  const todayMax = maxTodayHour(now);

  const update = useCallback(
    (next: Partial<ScheduleDraft>) => setDraft(mode, { ...draft, ...next }),
    [draft, mode, setDraft],
  );
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const showLockedNotice = (reason: LockReason | null) =>
    Alert.alert(
      'Entry locked',
      reason === 'edits'
        ? 'Past entries can only be edited up to 2 times.'
        : 'Entries older than 24 hours are locked and cannot be edited.',
    );

  const sortedSleeps = useMemo(
    () =>
      draft.sleeps
        .map((s, i) => ({ s, i, end: entryEndHour('sleep', s, today) }))
        .sort((a, b) => b.end - a.end),
    [draft.sleeps, today],
  );

  const sortedTrainings = useMemo(
    () =>
      draft.trainings
        .map((tr, i) => ({ tr, i, at: entryEndHour('training', tr, today) }))
        .sort((a, b) => b.at - a.at),
    [draft.trainings, today],
  );

  const sortedDuties = useMemo(
    () =>
      draft.duties
        .map((d, i) => ({ d, i, end: entryEndHour('duty', d, today) }))
        .sort((a, b) => b.end - a.end),
    [draft.duties, today],
  );

  const templatesLocked = useMemo(
    () =>
      draft.sleeps.some((s) => !s.isDefault || (s.edits ?? 0) > 0) ||
      draft.duties.some((d) => !d.isDefault || (d.edits ?? 0) > 0) ||
      draft.trainings.some((tr) => !tr.isDefault || (tr.edits ?? 0) > 0),
    [draft.duties, draft.sleeps, draft.trainings],
  );

  if (ctx.preset) {
    return (
      <Screen header={<Header title="Schedule" onBack={back} />}>
        <View style={styles.readonly}>
          <Text variant="heading">Demo preset active</Text>
          <Text variant="body" tone="secondary">
            {ctx.preset.title} uses a fixed 72-hour history: {ctx.preset.subtitle}. Exit the demo to
            edit your own schedule.
          </Text>
          <Button label="Exit demo" variant="secondary" onPress={() => activatePreset(null)} />
        </View>
      </Screen>
    );
  }

  const saveModal = () => {
    if (!modal) return;
    if (modal.kind === 'sleep') {
      const offset = modal.draft.day;
      const wake = clampHourForDay(modal.draft.wake, offset, now);
      const next: SleepDraft = {
        ...modal.draft,
        wake,
        dayIndex: today + offset,
        createdAt: modal.index == null ? Date.now() : (modal.draft.createdAt ?? Date.now()),
        edits: modal.index == null ? 0 : (modal.draft.edits ?? 0) + 1,
        isDefault: modal.index == null ? false : modal.draft.isDefault,
      };
      const stamped = stampEntry('s', next, today, Date.now(), false);
      update({
        sleeps: modal.index == null ? [...draft.sleeps, stamped] : replaceAt(draft.sleeps, modal.index, stamped),
      });
    } else if (modal.kind === 'training') {
      const offset = modal.draft.day;
      const at = clampHourForDay(modal.draft.at, offset, now);
      const next: TrainingDraft = {
        ...modal.draft,
        at,
        dayIndex: today + offset,
        createdAt: modal.index == null ? Date.now() : (modal.draft.createdAt ?? Date.now()),
        edits: modal.index == null ? 0 : (modal.draft.edits ?? 0) + 1,
        isDefault: modal.index == null ? false : modal.draft.isDefault,
      };
      const stamped = stampEntry('t', next, today, Date.now(), false);
      update({
        trainings:
          modal.index == null
            ? [...draft.trainings, stamped]
            : replaceAt(draft.trainings, modal.index, stamped),
      });
    } else {
      const offset = modal.draft.day;
      const next: DutyDraft = {
        ...modal.draft,
        dayIndex: today + offset,
        createdAt: modal.index == null ? Date.now() : (modal.draft.createdAt ?? Date.now()),
        edits: modal.index == null ? 0 : (modal.draft.edits ?? 0) + 1,
        isDefault: modal.index == null ? false : modal.draft.isDefault,
      };
      const stamped = stampEntry('d', next, today, Date.now(), false);
      update({
        duties: modal.index == null ? [...draft.duties, stamped] : replaceAt(draft.duties, modal.index, stamped),
      });
    }
    setModal(null);
  };

  const removeModalEntry = () => {
    if (!modal || modal.index == null) return;
    if (modal.kind === 'sleep') {
      update({ sleeps: draft.sleeps.filter((_, j) => j !== modal.index) });
    } else if (modal.kind === 'training') {
      update({ trainings: draft.trainings.filter((_, j) => j !== modal.index) });
    } else {
      update({ duties: draft.duties.filter((_, j) => j !== modal.index) });
    }
    setModal(null);
  };

  const renderModalBody = () => {
    if (!modal) return null;
    const isNew = modal.index == null;

    if (modal.kind === 'sleep') {
      const s = modal.draft;
      const hrs = sleepHours(s);
      const valid = hrs > 0;
      const end = entryEndHour('sleep', s, today);
      const startDay = s.bed > s.wake ? dayLabel(s.day - 1) : dayLabel(s.day);
      const note = isNew
        ? now - end > 24
          ? 'Older than 24 h — locks as soon as you add it.'
          : 'Editable up to 2 times within 24 h.'
        : modal.remainingEdits === 1
          ? 'Last edit — locks after saving.'
          : `${modal.remainingEdits} edits remaining within 24 h.`;

      return (
        <View style={styles.sheetBody}>
          <Text variant="label" tone="secondary">
            {startDay} {formatClock(s.bed)} → {dayLabel(s.day)} {formatClock(s.wake)} ·{' '}
            {valid ? formatDuration(hrs) : '0m'}
          </Text>
          <Stepper
            label="Woke up"
            value={s.day}
            step={1}
            min={-3}
            max={0}
            format={dayLabel}
            onChange={(day) =>
              setModal({
                ...modal,
                draft: { ...s, day, wake: clampHourForDay(s.wake, day, now) },
              })
            }
          />
          <TimeField
            label="Fell asleep"
            detail={s.bed > s.wake ? `Starts ${dayLabel(s.day - 1)}` : `Same day (${dayLabel(s.day)})`}
            hour={s.bed}
            onChange={(bed) => setModal({ ...modal, draft: { ...s, bed } })}
          />
          <TimeField
            label="Woke at"
            detail={s.day === 0 ? `Capped at current time (${formatClock(todayMax)})` : undefined}
            hour={s.wake}
            max={s.day === 0 ? todayMax : undefined}
            onChange={(wake) => setModal({ ...modal, draft: { ...s, wake } })}
          />
          {!valid && (
            <Text variant="caption" tone="RED">
              Bedtime and wake time cannot be the same.
            </Text>
          )}
          <Text variant="caption" tone="tertiary">
            {note}
          </Text>
          <View style={styles.sheetActions}>
            <Button label={isNew ? 'Add sleep' : 'Save changes'} onPress={saveModal} disabled={!valid} />
            {!isNew && (
              <Button label="Remove sleep" variant="ghost" onPress={removeModalEntry} />
            )}
          </View>
        </View>
      );
    }

    if (modal.kind === 'training') {
      const tr = modal.draft;
      const end = entryEndHour('training', tr, today);
      const note = isNew
        ? now - end > 24
          ? 'Older than 24 h — locks as soon as you add it.'
          : 'Editable up to 2 times within 24 h.'
        : modal.remainingEdits === 1
          ? 'Last edit — locks after saving.'
          : `${modal.remainingEdits} edits remaining within 24 h.`;

      return (
        <View style={styles.sheetBody}>
          <Stepper
            label="Day"
            value={tr.day}
            step={1}
            min={-2}
            max={0}
            format={dayLabel}
            onChange={(day) =>
              setModal({
                ...modal,
                draft: { ...tr, day, at: clampHourForDay(tr.at, day, now) },
              })
            }
          />
          <TimeField
            label="Started"
            detail={tr.day === 0 ? `Capped at current time (${formatClock(todayMax)})` : undefined}
            hour={tr.at}
            max={tr.day === 0 ? todayMax : undefined}
            onChange={(at) => setModal({ ...modal, draft: { ...tr, at } })}
          />
          <Slider
            label="Effort (RPE)"
            value={tr.rpe}
            min={1}
            max={10}
            step={1}
            onChange={(rpe) => setModal({ ...modal, draft: { ...tr, rpe } })}
            hint="1 is very easy, 10 is maximal"
          />
          <Slider
            label="Duration"
            value={tr.durationMin}
            min={15}
            max={180}
            step={15}
            format={(v) => formatDuration(v / 60)}
            onChange={(durationMin) => setModal({ ...modal, draft: { ...tr, durationMin } })}
          />
          <Text variant="caption" tone="tertiary">
            {note}
          </Text>
          <View style={styles.sheetActions}>
            <Button label={isNew ? 'Add session' : 'Save changes'} onPress={saveModal} />
            {!isNew && <Button label="Remove session" variant="ghost" onPress={removeModalEntry} />}
          </View>
        </View>
      );
    }

    const d = modal.draft;
    const end = entryEndHour('duty', d, today);
    const isFuture = end > now;
    const note = isFuture
      ? 'Upcoming leg stays editable until completed.'
      : isNew
        ? now - end > 24
          ? 'Older than 24 h — locks as soon as you add it.'
          : 'Editable up to 2 times within 24 h.'
        : modal.remainingEdits === 1
          ? 'Last edit — locks after saving.'
          : `${modal.remainingEdits} edits remaining within 24 h.`;

    return (
      <View style={styles.sheetBody}>
        <Text variant="label" tone="secondary">
          {dayLabel(d.day)} · {formatClock(d.signOn)} → {formatClock(d.signOff)} ·{' '}
          {formatDuration(dutyHours(d))}
        </Text>
        <Stepper
          label="Signs on"
          value={d.day}
          step={1}
          min={-3}
          max={1}
          format={dayLabel}
          onChange={(day) => setModal({ ...modal, draft: { ...d, day } })}
        />
        <TimeField
          label="Sign on"
          hour={d.signOn}
          onChange={(signOn) => setModal({ ...modal, draft: { ...d, signOn } })}
        />
        <TimeField
          label="Sign off"
          hour={d.signOff}
          onChange={(signOff) => setModal({ ...modal, draft: { ...d, signOff } })}
        />
        <Text variant="caption" tone="tertiary">
          {note}
        </Text>
        <View style={styles.sheetActions}>
          <Button label={isNew ? 'Add leg' : 'Save changes'} onPress={saveModal} />
          {!isNew && <Button label="Remove leg" variant="ghost" onPress={removeModalEntry} />}
        </View>
      </View>
    );
  };

  return (
    <Screen
      header={<Header title={mode === 'athlete' ? 'Sleep and training' : 'Roster and sleep'} onBack={back} />}
      footer={<Button label="Done" onPress={back} />}
    >
      <Timeline72h
        schedule={ctx.schedule}
        now={now}
        score={outlook.assessment.score}
        reservoir={outlook.assessment.reservoir}
        sleep72h={outlook.assessment.effectiveSleep72h}
        mode={mode}
      />

      {mode === 'duty' && demoMode && (
        <Section title="Templates">
          {templatesLocked ? (
            <Text variant="caption" tone="secondary">
              Templates are locked once you have customised entries.
            </Text>
          ) : (
            <View style={styles.row}>
              <Button
                label="Night turns"
                variant="secondary"
                size="md"
                style={styles.flex}
                onPress={() => setDraft(mode, materializeDraft(nightTurnTemplate(), now, nowMs, true))}
              />
              <Button
                label="Day turns"
                variant="secondary"
                size="md"
                style={styles.flex}
                onPress={() => setDraft(mode, materializeDraft(dayTurnTemplate(), now, nowMs, true))}
              />
              {(draft.sleeps.length > 0 || draft.duties.length > 0) && (
                <Button
                  label="Clear"
                  variant="ghost"
                  size="md"
                  onPress={() => setDraft(mode, emptyDraft())}
                />
              )}
            </View>
          )}
        </Section>
      )}

      {mode === 'duty' && (
        <Section title="Duty legs">
          {sortedDuties.length === 0 ? (
            <Text variant="caption" tone="secondary">
              No duty legs scheduled yet.
            </Text>
          ) : (
            <Divider />
          )}
          {sortedDuties.map(({ d, i, end }) => {
            const lock = entryLockState('duty', d, now, nowMs);
            const offset = entryDayOffset(d, today);
            return (
              <View key={d.id ?? `d${i}`}>
                <EntryCard
                  title={`${d.label ?? `Leg ${i + 1}`} · ${dayLabel(offset)}`}
                  subtitle={`${formatClock(d.signOn)} → ${formatClock(d.signOff)} · ${lockCaption(lock.locked, lock.reason, lock.remainingEdits, end > now)}`}
                  badge={formatDuration(dutyHours(d))}
                  locked={lock.locked}
                  onPress={() =>
                    setModal({
                      kind: 'duty',
                      index: i,
                      draft: { ...d, day: offset },
                      remainingEdits: lock.remainingEdits,
                    })
                  }
                  onLockedPress={() => showLockedNotice(lock.reason)}
                />
                <Divider />
              </View>
            );
          })}
          <Button
            label="Add duty leg"
            variant="ghost"
            size="md"
            onPress={() =>
              setModal({
                kind: 'duty',
                index: null,
                draft: defaultNewDuty(draft.duties.length),
                remainingEdits: 2,
              })
            }
          />
        </Section>
      )}

      <Section title="Sleep, last 72 hours">
        {sortedSleeps.length === 0 ? (
          <Text variant="caption" tone="secondary">
            No sleep logged yet. Add recent nights for an accurate readiness curve.
          </Text>
        ) : (
          <Divider />
        )}
        {sortedSleeps.map(({ s, i }) => {
          const lock = entryLockState('sleep', s, now, nowMs);
          const offset = entryDayOffset(s, today);
          return (
            <View key={s.id ?? `s${i}`}>
              <EntryCard
                title={sleepHeadline(s, today)}
                subtitle={sleepDetail(s, today, lock.locked, lock.reason, lock.remainingEdits)}
                badge={formatDuration(sleepHours(s))}
                locked={lock.locked}
                onPress={() =>
                  setModal({
                    kind: 'sleep',
                    index: i,
                    draft: { ...s, day: offset },
                    remainingEdits: lock.remainingEdits,
                  })
                }
                onLockedPress={() => showLockedNotice(lock.reason)}
              />
              <Divider />
            </View>
          );
        })}
        <Button
          label="Add sleep"
          variant="ghost"
          size="md"
          onPress={() =>
            setModal({
              kind: 'sleep',
              index: null,
              draft: defaultNewSleep(now),
              remainingEdits: 2,
            })
          }
        />
      </Section>

      {mode === 'athlete' && (
        <Section title="Training">
          {sortedTrainings.length === 0 ? (
            <Text variant="caption" tone="secondary">
              No sessions in the last 48 hours.
            </Text>
          ) : (
            <Divider />
          )}
          {sortedTrainings.map(({ tr, i }) => {
            const lock = entryLockState('training', tr, now, nowMs);
            const offset = entryDayOffset(tr, today);
            return (
              <View key={tr.id ?? `t${i}`}>
                <EntryCard
                  title={`${dayLabel(offset)} · ${formatClock(tr.at)}`}
                  subtitle={`RPE ${tr.rpe} · ${lockCaption(lock.locked, lock.reason, lock.remainingEdits, false)}`}
                  badge={formatDuration(tr.durationMin / 60)}
                  locked={lock.locked}
                  onPress={() =>
                    setModal({
                      kind: 'training',
                      index: i,
                      draft: { ...tr, day: offset },
                      remainingEdits: lock.remainingEdits,
                    })
                  }
                  onLockedPress={() => showLockedNotice(lock.reason)}
                />
                <Divider />
              </View>
            );
          })}
          <Button
            label="Add training session"
            variant="ghost"
            size="md"
            onPress={() =>
              setModal({
                kind: 'training',
                index: null,
                draft: defaultNewTraining(now),
                remainingEdits: 2,
              })
            }
          />
        </Section>
      )}

      <Section title="Tonight">
        {draft.plannedBedtime == null ? (
          <Button label="Set planned bedtime" variant="ghost" size="md" onPress={() => update({ plannedBedtime: 23 })} />
        ) : (
          <View style={styles.block}>
            <View style={styles.blockHead}>
              <Text variant="label" tone="secondary">
                Planned bedtime
              </Text>
              <Pressable
                onPress={() => update({ plannedBedtime: null })}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Remove Planned bedtime"
              >
                <Text variant="label" tone="tertiary">
                  Remove
                </Text>
              </Pressable>
            </View>
            <TimeField
              label="Going to bed"
              detail="Keeps the peak window clear of your wind-down"
              hour={draft.plannedBedtime}
              onChange={(plannedBedtime) => update({ plannedBedtime })}
            />
          </View>
        )}
      </Section>

      <Sheet
        visible={modal != null}
        onClose={() => setModal(null)}
        title={
          modal == null
            ? ''
            : modal.kind === 'sleep'
              ? modal.index == null
                ? 'Add sleep'
                : 'Edit sleep'
              : modal.kind === 'training'
                ? modal.index == null
                  ? 'Add training session'
                  : 'Edit training session'
                : modal.index == null
                  ? 'Add duty leg'
                  : 'Edit duty leg'
        }
      >
        {renderModalBody()}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: space.sm },
  summaryCard: {
    marginTop: space.sm,
    padding: space.lg,
    borderRadius: radius.md,
    gap: space.md,
  },
  summaryTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryStats: { gap: space.xs },
  scoreRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  summaryRight: { gap: 2 },
  timelineWrap: { gap: space.xs },
  timelineRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  trackLabel: { width: 58 },
  timelineLabels: { flexDirection: 'row', justifyContent: 'space-between' },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 62,
    paddingVertical: space.sm,
    gap: space.md,
  },
  entryText: { flex: 1, gap: 2 },
  entryRight: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  block: { paddingVertical: space.sm },
  blockHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: space.sm,
  },
  sheetBody: { gap: space.xs, paddingTop: space.sm },
  sheetActions: { gap: space.sm, marginTop: space.md },
  readonly: { gap: space.lg, paddingTop: space.xl },
});
