import { StyleSheet, View } from 'react-native';

import type { Mode } from '@/core/types';
import { Sheet, Text, space } from '@/ui';

const SHARED = [
  {
    title: 'Sleep battery',
    body: 'How charged you are from sleep. 100% is full. It drops while you are awake and fills while you sleep. Night sleep fills it better than sleep in the afternoon.',
  },
  {
    title: 'Schedule score',
    body: 'A freshness number from your logged sleep, the time of day, and recent hard work. This updates before you take the 60-second check.',
  },
  {
    title: 'Sleep, 72 h',
    body: 'How much you slept in the last three days. Daytime sleep counts for less, because it restores you less than sleep at night.',
  },
] as const;

const CHART = {
  title: 'The graph',
  body: 'Higher means fresher. The dot is right now. The two dashed lines are 50 and 75: below 50 is a rough patch, above 75 is a good one. The grey bar along the bottom is sleep. The times underneath are the clock.',
} as const;

const ATHLETE = [
  CHART,
  {
    title: 'The curve',
    body: 'How the schedule score is expected to rise and fall over the next day. It dips when you are due to sleep.',
  },
  {
    title: 'Peak window',
    body: 'The best two and a half hours to do the hard work. On the graph it is the shaded block labeled Peak. It sits in your sharper part of the day, at least an hour after waking and two hours before bed.',
  },
  {
    title: 'The big number',
    body: 'That appears on the home screen after you check in. It mixes your schedule with how fast you tapped and, if the camera could see you, how open your eyes stayed. Green means push. Amber means keep it light. Red means rest.',
  },
] as const;

const DUTY = [
  CHART,
  {
    title: 'The curve',
    body: 'How alert the schedule expects you to be over the next day, including during a night shift.',
  },
  {
    title: 'Lowest alertness',
    body: 'The hour on the next duty when the body clock is weakest. That is when a microsleep is most likely.',
  },
  {
    title: 'The big number',
    body: 'That appears on the home screen after you check in. Fit means you can sign on. Caution means use a second pair of eyes. Unfit means rest before safety-critical work.',
  },
] as const;

function Block({ title, body }: { title: string; body: string }) {
  return (
    <View style={styles.block}>
      <Text variant="bodyStrong">{title}</Text>
      <Text variant="body" tone="secondary">
        {body}
      </Text>
    </View>
  );
}

export function ReadinessGuide({
  visible,
  mode,
  onClose,
}: {
  visible: boolean;
  mode: Mode;
  onClose: () => void;
}) {
  const extra = mode === 'athlete' ? ATHLETE : DUTY;
  return (
    <Sheet visible={visible} onClose={onClose} title="What this means">
      <Text variant="body" tone="secondary" style={styles.lead}>
        Sleep battery, the schedule score, and sleep over 72 hours are on the Schedule screen.
      </Text>
      {SHARED.map((item) => (
        <Block key={item.title} title={item.title} body={item.body} />
      ))}
      {extra.map((item) => (
        <Block key={item.title} title={item.title} body={item.body} />
      ))}
      <Text variant="caption" tone="tertiary">
        The schedule numbers come from the sleep and training you log. A check on the home screen
        makes the big readiness score.
      </Text>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  lead: { marginBottom: space.lg },
  block: { gap: 4, marginBottom: space.lg },
});
