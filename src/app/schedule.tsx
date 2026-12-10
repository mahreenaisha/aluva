import { router } from 'expo-router';
import { useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatDuration } from '@/core/clock';
import {
  dayLabel,
  dayTurnTemplate,
  nightTurnTemplate,
  sleepHours,
  type DutyDraft,
  type ScheduleDraft,
  type SleepDraft,
  type TrainingDraft,
} from '@/core/scheduleDraft';
import { useApp } from '@/state/appStore';
import { useCheckContext, useOutlook } from '@/state/context';
import {
  Button,
  Divider,
  Header,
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

function BlockHead({ title, onRemove }: { title: string; onRemove?: () => void }) {
  return (
    <View style={styles.blockHead}>
      <Text variant="label" tone="secondary">
        {title}
      </Text>
      {onRemove && (
        <Pressable onPress={onRemove} hitSlop={12} accessibilityRole="button" accessibilityLabel={`Remove ${title}`}>
          <Text variant="label" tone="tertiary">
            Remove
          </Text>
        </Pressable>
      )}
    </View>
  );
}

function SleepEditor({
  sleep,
  onChange,
  onRemove,
  minDay,
}: {
  sleep: SleepDraft;
  onChange: (s: SleepDraft) => void;
  onRemove?: () => void;
  minDay: number;
}) {
  return (
    <View style={styles.block}>
      <BlockHead title={`Sleep · ${formatDuration(sleepHours(sleep))}`} onRemove={onRemove} />
      <Stepper
        label="Woke up"
        value={sleep.day}
        step={1}
        min={minDay}
        max={0}
        format={dayLabel}
        onChange={(day) => onChange({ ...sleep, day })}
      />
      <TimeField label="Fell asleep" hour={sleep.bed} onChange={(bed) => onChange({ ...sleep, bed })} />
      <TimeField label="Woke at" hour={sleep.wake} onChange={(wake) => onChange({ ...sleep, wake })} />
    </View>
  );
}

function TrainingEditor({
  training,
  onChange,
  onRemove,
}: {
  training: TrainingDraft;
  onChange: (t: TrainingDraft) => void;
  onRemove: () => void;
}) {
  return (
    <View style={styles.block}>
      <BlockHead title="Training session" onRemove={onRemove} />
      <Stepper
        label="Day"
        value={training.day}
        step={1}
        min={-2}
        max={0}
        format={dayLabel}
        onChange={(day) => onChange({ ...training, day })}
      />
      <TimeField label="Started" hour={training.at} onChange={(at) => onChange({ ...training, at })} />
      <Slider
        label="Effort (RPE)"
        value={training.rpe}
        min={1}
        max={10}
        step={1}
        onChange={(rpe) => onChange({ ...training, rpe })}
        hint="1 is very easy, 10 is maximal"
      />
      <Slider
        label="Duration"
        value={training.durationMin}
        min={15}
        max={180}
        step={15}
        format={(v) => formatDuration(v / 60)}
        onChange={(durationMin) => onChange({ ...training, durationMin })}
      />
    </View>
  );
}

function DutyEditor({
  duty,
  index,
  onChange,
  onRemove,
}: {
  duty: DutyDraft;
  index: number;
  onChange: (d: DutyDraft) => void;
  onRemove: () => void;
}) {
  return (
    <View style={styles.block}>
      <BlockHead title={duty.label ?? `Leg ${index + 1}`} onRemove={onRemove} />
      <Stepper
        label="Signs on"
        value={duty.day}
        step={1}
        min={-3}
        max={1}
        format={dayLabel}
        onChange={(day) => onChange({ ...duty, day })}
      />
      <TimeField label="Sign on" hour={duty.signOn} onChange={(signOn) => onChange({ ...duty, signOn })} />
      <TimeField label="Sign off" hour={duty.signOff} onChange={(signOff) => onChange({ ...duty, signOff })} />
    </View>
  );
}

function replaceAt<T>(list: readonly T[], i: number, value: T): T[] {
  return list.map((v, j) => (j === i ? value : v));
}

export default function ScheduleScreen() {
  const t = useTheme();
  const mode = useApp((s) => s.mode);
  const draft = useApp((s) => s.drafts[s.mode]);
  const setDraft = useApp((s) => s.setDraft);
  const activatePreset = useApp((s) => s.activatePreset);
  const ctx = useCheckContext();
  const outlook = useOutlook(ctx);

  const update = useCallback((next: Partial<ScheduleDraft>) => setDraft(mode, { ...draft, ...next }), [draft, mode, setDraft]);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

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

  const sleeps = draft.sleeps
    .map((s, i) => ({ s, i }))
    .sort((a, b) => b.s.day - a.s.day || b.s.wake - a.s.wake);

  return (
    <Screen
      header={<Header title={mode === 'athlete' ? 'Sleep and training' : 'Roster and sleep'} onBack={back} />}
      footer={<Button label="Done" onPress={back} />}
    >
      <View style={[styles.live, { backgroundColor: t.surface }]} accessibilityLiveRegion="polite">
        <Text variant="label" tone="secondary">
          Schedule score now
        </Text>
        <Text variant="bodyStrong" tabular>
          {Math.round(outlook.assessment.score)} · reservoir {Math.round(outlook.assessment.reservoir)}%
        </Text>
      </View>

      {mode === 'duty' && (
        <Section title="Templates">
          <View style={styles.row}>
            <Button label="Night turns" variant="secondary" size="md" style={styles.flex} onPress={() => setDraft(mode, nightTurnTemplate())} />
            <Button label="Day turns" variant="secondary" size="md" style={styles.flex} onPress={() => setDraft(mode, dayTurnTemplate())} />
          </View>
        </Section>
      )}

      {mode === 'duty' && (
        <Section title="Duty legs">
          {draft.duties.map((d, i) => (
            <View key={`d${i}`}>
              {i > 0 && <Divider />}
              <DutyEditor
                duty={d}
                index={i}
                onChange={(next) => update({ duties: replaceAt(draft.duties, i, next) })}
                onRemove={() => update({ duties: draft.duties.filter((_, j) => j !== i) })}
              />
            </View>
          ))}
          <Button
            label="Add duty leg"
            variant="ghost"
            size="md"
            onPress={() =>
              update({
                duties: [...draft.duties, { day: 0, signOn: 22, signOff: 6, label: `Leg ${draft.duties.length + 1}` }],
              })
            }
          />
        </Section>
      )}

      <Section title="Sleep, last 72 hours">
        {sleeps.map(({ s, i }, k) => (
          <View key={`s${i}`}>
            {k > 0 && <Divider />}
            <SleepEditor
              sleep={s}
              minDay={-3}
              onChange={(next) => update({ sleeps: replaceAt(draft.sleeps, i, next) })}
              onRemove={draft.sleeps.length > 1 ? () => update({ sleeps: draft.sleeps.filter((_, j) => j !== i) }) : undefined}
            />
          </View>
        ))}
        <Button
          label="Add sleep"
          variant="ghost"
          size="md"
          onPress={() => update({ sleeps: [...draft.sleeps, { day: 0, bed: 14, wake: 15 }] })}
        />
      </Section>

      {mode === 'athlete' && (
        <Section title="Training">
          {draft.trainings.length === 0 && (
            <Text variant="caption" tone="secondary">
              No sessions in the last 48 hours.
            </Text>
          )}
          {draft.trainings.map((tr, i) => (
            <View key={`t${i}`}>
              {i > 0 && <Divider />}
              <TrainingEditor
                training={tr}
                onChange={(next) => update({ trainings: replaceAt(draft.trainings, i, next) })}
                onRemove={() => update({ trainings: draft.trainings.filter((_, j) => j !== i) })}
              />
            </View>
          ))}
          <Button
            label="Add training session"
            variant="ghost"
            size="md"
            onPress={() => update({ trainings: [...draft.trainings, { day: 0, at: 7, rpe: 7, durationMin: 60 }] })}
          />
        </Section>
      )}

      <Section title="Tonight">
        {draft.plannedBedtime == null ? (
          <Button label="Set planned bedtime" variant="ghost" size="md" onPress={() => update({ plannedBedtime: 23 })} />
        ) : (
          <View style={styles.block}>
            <BlockHead title="Planned bedtime" onRemove={() => update({ plannedBedtime: null })} />
            <TimeField
              label="Going to bed"
              detail="Keeps the peak window clear of your wind-down"
              hour={draft.plannedBedtime}
              onChange={(plannedBedtime) => update({ plannedBedtime })}
            />
          </View>
        )}
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: space.sm },
  live: {
    marginTop: space.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.md,
  },
  block: { paddingVertical: space.sm },
  blockHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: space.sm,
  },
  readonly: { gap: space.lg, paddingTop: space.xl },
});
