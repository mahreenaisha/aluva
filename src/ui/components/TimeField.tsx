import * as Haptics from 'expo-haptics';
import { memo, useCallback, useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View, type AccessibilityActionEvent } from 'react-native';

import { formatClock } from '@/core/clock';

import { layout, radius, space, useTheme } from '../theme';
import { Icon } from './Icon';
import { Text } from './Text';

export interface StepperProps {
  label: string;
  detail?: string;
  value: number;
  step: number;
  min?: number;
  max?: number;
  wrap?: number;
  format: (value: number) => string;
  onChange: (value: number) => void;
}

/** Press-and-hold accelerates, which keeps time entry fast without a picker dependency. */
export const Stepper = memo(function Stepper({
  label,
  detail,
  value,
  step,
  min = -Infinity,
  max = Infinity,
  wrap,
  format,
  onChange,
}: StepperProps) {
  const t = useTheme();
  const valueRef = useRef(value);
  valueRef.current = value;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const apply = useCallback(
    (dir: 1 | -1) => {
      let next = valueRef.current + dir * step;
      if (wrap != null) next = ((next % wrap) + wrap) % wrap;
      else next = Math.min(max, Math.max(min, next));
      if (next === valueRef.current) return;
      valueRef.current = next;
      onChange(next);
    },
    [step, wrap, min, max, onChange],
  );

  const stop = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);
  useEffect(() => stop, [stop]);

  const hold = useCallback(
    (dir: 1 | -1) => {
      let delay = 260;
      const tick = () => {
        apply(dir);
        delay = Math.max(50, delay * 0.82);
        timer.current = setTimeout(tick, delay);
      };
      timer.current = setTimeout(tick, 380);
    },
    [apply],
  );

  const onAction = useCallback(
    (e: AccessibilityActionEvent) => apply(e.nativeEvent.actionName === 'increment' ? 1 : -1),
    [apply],
  );

  const button = (dir: 1 | -1) => (
    <Pressable
      accessible={false}
      importantForAccessibility="no"
      onPress={() => {
        void Haptics.selectionAsync().catch(() => undefined);
        apply(dir);
      }}
      onLongPress={() => hold(dir)}
      onPressOut={stop}
      delayLongPress={350}
      style={({ pressed }) => [
        styles.step,
        { backgroundColor: pressed ? t.surfacePressed : t.surface },
      ]}
    >
      <Icon name={dir === 1 ? 'plus' : 'minus'} size={18} />
    </Pressable>
  );

  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: format(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={onAction}
    >
      <View style={styles.text}>
        <Text variant="body">{label}</Text>
        {detail ? (
          <Text variant="caption" tone="secondary">
            {detail}
          </Text>
        ) : null}
      </View>
      <View style={styles.controls}>
        {button(-1)}
        <Text variant="bodyStrong" tabular style={styles.value} align="center">
          {format(value)}
        </Text>
        {button(1)}
      </View>
    </View>
  );
});

export interface TimeFieldProps {
  label: string;
  detail?: string;
  /** Hour of day, 0–24 (fractional). */
  hour: number;
  onChange: (hour: number) => void;
  stepMinutes?: number;
  min?: number;
  max?: number;
}

export const TimeField = memo(function TimeField({
  label,
  detail,
  hour,
  onChange,
  stepMinutes = 15,
  min,
  max,
}: TimeFieldProps) {
  const bounded = min != null || max != null;
  return (
    <Stepper
      label={label}
      detail={detail}
      value={hour}
      step={stepMinutes / 60}
      min={min ?? 0}
      max={max ?? 23.75}
      wrap={bounded ? undefined : 24}
      format={formatClock}
      onChange={onChange}
    />
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 60, gap: space.md },
  text: { flex: 1, gap: 2 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  step: {
    width: layout.minTouch - 4,
    height: layout.minTouch - 4,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  value: { minWidth: 64 },
});
