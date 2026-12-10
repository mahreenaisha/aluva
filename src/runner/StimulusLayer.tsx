import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

export interface StimulusLayerProps {
  stimOnset: SharedValue<number>;
  size: number;
  color: string;
}

/** Centre PVT dot. Visibility is driven from the UI thread, with no React render per trial. */
export const StimulusLayer = memo(function StimulusLayer({ stimOnset, size, color }: StimulusLayerProps) {
  const style = useAnimatedStyle(() => ({ opacity: stimOnset.get() >= 0 ? 1 : 0 }));
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
      <Animated.View
        style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: color }, style]}
      />
    </View>
  );
});

export interface SaccadeLayerProps {
  targetOn: SharedValue<number>;
  targetX: SharedValue<number>;
  targetY: SharedValue<number>;
  targetNoGo: SharedValue<number>;
  width: number;
  height: number;
  inset: { top: number; bottom: number; left: number; right: number };
  size: number;
  color: string;
}

/** Corner targets for the Go/No-Go phase: filled = tap, hollow ring = withhold. */
export const SaccadeLayer = memo(function SaccadeLayer({
  targetOn,
  targetX,
  targetY,
  targetNoGo,
  width,
  height,
  inset,
  size,
  color,
}: SaccadeLayerProps) {
  const margin = size * 0.6;
  const style = useAnimatedStyle(() => {
    const left = targetX.get() < 0 ? inset.left + margin : width - inset.right - margin - size;
    const top = targetY.get() < 0 ? inset.top + margin : height - inset.bottom - margin - size;
    const noGo = targetNoGo.get() === 1;
    return {
      opacity: targetOn.get(),
      transform: [{ translateX: left }, { translateY: top }],
      backgroundColor: noGo ? 'transparent' : color,
      borderWidth: noGo ? Math.max(3, size * 0.09) : 0,
    };
  });
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View
        style={[
          styles.target,
          { width: size, height: size, borderRadius: size / 2, borderColor: color },
          style,
        ]}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  target: { position: 'absolute', left: 0, top: 0 },
});
