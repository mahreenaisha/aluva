import * as Haptics from 'expo-haptics';
import { memo, useCallback, useRef, useState } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { layout, radius, space, useTheme } from '../theme';
import { Text } from './Text';

export interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  format?: (value: number) => string;
  hint?: string;
}

const THUMB = 26;

/**
 * Lightweight stepped slider. Values are coarse (RPE, minutes), so gesture callbacks
 * run on JS; no third-party slider dependency.
 */
export const Slider = memo(function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format = String,
  hint,
}: SliderProps) {
  const t = useTheme();
  const [width, setWidth] = useState(0);
  const last = useRef(value);
  last.current = value;

  const toValue = useCallback(
    (x: number) => {
      const usable = Math.max(1, width - THUMB);
      const ratio = Math.min(1, Math.max(0, (x - THUMB / 2) / usable));
      const raw = min + ratio * (max - min);
      return Math.min(max, Math.max(min, Math.round(raw / step) * step));
    },
    [width, min, max, step],
  );

  const commit = useCallback(
    (x: number) => {
      const next = toValue(x);
      if (next !== last.current) {
        last.current = next;
        void Haptics.selectionAsync().catch(() => undefined);
        onChange(next);
      }
    },
    [onChange, toValue],
  );

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: (e) => commit(e.x),
    onUpdate: (e) => commit(e.x),
  });

  const onAction = useCallback(
    (e: AccessibilityActionEvent) => {
      const delta = e.nativeEvent.actionName === 'increment' ? step : -step;
      const next = Math.min(max, Math.max(min, value + delta));
      if (next !== value) onChange(next);
    },
    [value, step, min, max, onChange],
  );

  const ratio = (value - min) / (max - min || 1);
  const thumbX = ratio * Math.max(0, width - THUMB);

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Text variant="body">{label}</Text>
        <Text variant="bodyStrong" tabular>
          {format(value)}
        </Text>
      </View>
      <GestureDetector gesture={pan}>
        <View
          style={styles.hit}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel={label}
          accessibilityHint={hint}
          accessibilityValue={{ min, max, now: value, text: format(value) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={onAction}
        >
          <View style={[styles.track, { backgroundColor: t.hairline }]}>
            <View
              style={[styles.fill, { backgroundColor: t.primary, width: thumbX + THUMB / 2 }]}
            />
          </View>
          <View
            style={[
              styles.thumb,
              { backgroundColor: t.bg, borderColor: t.primary, transform: [{ translateX: thumbX }] },
            ]}
          />
        </View>
      </GestureDetector>
    </View>
  );
});

const styles = StyleSheet.create({
  root: { gap: space.xs, paddingVertical: space.sm },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  hit: { height: layout.minTouch, justifyContent: 'center' },
  track: { height: 4, borderRadius: radius.pill, overflow: 'hidden' },
  fill: { height: 4 },
  thumb: {
    position: 'absolute',
    left: 0,
    width: THUMB,
    height: THUMB,
    borderRadius: THUMB / 2,
    borderWidth: 2,
  },
});
