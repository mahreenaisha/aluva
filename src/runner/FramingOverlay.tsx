import { memo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, IconButton, Text, layout, radius, space } from '@/ui';

import type { Framing } from './useOcularSession';

export interface FramingOverlayProps {
  framing: Framing;
  onStart: () => void;
  onSkipCamera: () => void;
  onClose: () => void;
}

/** Face oval cut-out over the live preview, with a tracking-confidence bar. */
export const FramingOverlay = memo(function FramingOverlay({
  framing,
  onStart,
  onSkipCamera,
  onClose,
}: FramingOverlayProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const rx = Math.min(width * 0.36, 170);
  const ry = rx * 1.32;
  const cx = width / 2;
  const cy = height * 0.4;
  const mask = `M0 0H${width}V${height}H0Z M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
  const ok = framing.faceFound;

  const status = framing.benchmarking
    ? 'Measuring this phone…'
    : ok
      ? 'Face found. Hold this position.'
      : framing.confidence > 0.2
        ? 'Almost. Centre your face and hold still.'
        : 'Looking for your face. Try brighter, even light.';

  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Path d={mask} fill="rgba(0,0,0,0.62)" fillRule="evenodd" />
        <Ellipse
          cx={cx}
          cy={cy}
          rx={rx}
          ry={ry}
          stroke={ok ? '#FFFFFF' : 'rgba(255,255,255,0.45)'}
          strokeWidth={ok ? 3 : 1.5}
          strokeDasharray={ok ? undefined : '6 8'}
          fill="none"
        />
      </Svg>

      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <IconButton icon="chevron-left" label="Back" onPress={onClose} color="#FFFFFF" />
      </View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <View style={styles.inner}>
          <Text variant="bodyStrong" style={styles.light} accessibilityLiveRegion="polite">
            {status}
          </Text>
          <View
            style={styles.bar}
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel="Face tracking confidence"
            accessibilityValue={{ min: 0, max: 100, now: Math.round(framing.confidence * 100) }}
          >
            <View style={[styles.fill, { width: `${Math.round(framing.confidence * 100)}%` }]} />
          </View>
          <Button label={ok ? 'Start check' : 'Start anyway'} onPress={onStart} disabled={framing.benchmarking} palette="dark" />
          <Button label="Continue without camera" variant="ghost" size="md" onPress={onSkipCamera} palette="dark" />
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: space.sm, alignItems: 'flex-start' },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center' },
  inner: { width: '100%', maxWidth: layout.maxContentWidth, paddingHorizontal: layout.gutter, gap: space.md },
  light: { color: '#FFFFFF', textAlign: 'center' },
  bar: { height: 4, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' },
  fill: { height: 4, backgroundColor: '#FFFFFF' },
});
