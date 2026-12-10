import { memo, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text, space } from '@/ui';

import type { HudSnapshot } from './useOcularSession';

const INK = '#0D0D0D';
const MUTED = '#8E8E93';

export interface HudProps {
  snapshot: (() => HudSnapshot) | null;
  lastRt: number | null;
  width: number;
}

/**
 * Optional telemetry strip. Re-renders itself at 5 Hz from refs, so the rest of the
 * test screen never re-renders for camera data.
 */
export const Hud = memo(function Hud({ snapshot, lastRt, width }: HudProps) {
  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  useEffect(() => {
    if (!snapshot) return;
    const id = setInterval(() => setSnap(snapshot()), 200);
    return () => clearInterval(id);
  }, [snapshot]);

  const w = Math.min(width * 0.42, 180);
  const h = 28;
  let d = '';
  if (snap && snap.ear.length > 1) {
    const n = snap.ear.length;
    snap.ear.forEach((v, i) => {
      const x = (i / (n - 1)) * w;
      const y = h - Math.min(1, Math.max(0, v / 0.4)) * h;
      d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
    });
  }

  return (
    <View style={styles.strip} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {snapshot ? (
        <View>
          <Svg width={w} height={h}>
            <Path d={d} stroke={INK} strokeWidth={1.4} fill="none" />
          </Svg>
          <Text variant="overline" style={styles.muted} maxFontSizeMultiplier={1.3}>
            Eye openness
          </Text>
        </View>
      ) : (
        <View />
      )}
      <View style={styles.right}>
        {snapshot && (
          <Text variant="label" tabular style={styles.ink} maxFontSizeMultiplier={1.3}>
            {snap ? `${Math.round(snap.confidence * 100)}%` : '–'} tracking
          </Text>
        )}
        <Text variant="label" tabular style={styles.ink} maxFontSizeMultiplier={1.3}>
          {lastRt == null ? '–' : `${Math.round(lastRt)} ms`} last
        </Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  strip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: space.xl,
    paddingVertical: space.md,
  },
  right: { alignItems: 'flex-end', gap: 2 },
  ink: { color: INK },
  muted: { color: MUTED },
});
