import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

const LETTERS = [
  // a
  'M203,262 H143 V166.5 A41,39 0 1 0 125,198.8 V262.4 A101,98.5 0 1 1 203,166.5 Z',
  // l
  'M215,1 H275 V262 H215 Z',
  // u
  'M287,68 H347 V166.5 A36.5,41.5 0 0 0 420,166.5 V68 H480 V166.5 A96.5,98.5 0 0 1 287,166.5 Z',
  // v
  'M466,68 H528 L576.5,203 L625,68 H689 L606,252 Q576.5,272 547,252 Z',
  // a
  'M862,262 H802 V166.5 A41,39 0 1 0 784,198.8 V262.4 A101,98.5 0 1 1 862,166.5 Z',
] as const;

const STAGGER_MS = 180;
const LETTER_IN_MS = 480;
const HOLD_MS = 1400;
const FADE_OUT_MS = 560;

function AnimatedGlyph({ path, index, active }: { path: string; index: number; active: boolean }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    if (!active) return;
    progress.set(
      withDelay(
        index * STAGGER_MS,
        withTiming(1, {
          duration: LETTER_IN_MS,
          easing: Easing.out(Easing.cubic),
          reduceMotion: ReduceMotion.System,
        }),
      ),
    );
  }, [active, index, progress]);

  const style = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [
      { translateY: (1 - progress.get()) * 22 },
      { scale: 0.92 + progress.get() * 0.08 },
    ],
  }));

  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      <Svg viewBox="0 0 864 266" style={StyleSheet.absoluteFill} accessible={false}>
        <Path d={path} fill="#FFFFFF" />
      </Svg>
    </Animated.View>
  );
}

/** Slow letter-by-letter splash reveal of the `aluva` wordmark before showing the loaded app. */
export function SplashOverlay({ onDone }: { onDone: () => void }) {
  const { width } = useWindowDimensions();
  const [active, setActive] = useState(false);
  const startedRef = useRef(false);
  const containerOpacity = useSharedValue(1);
  const wordWidth = Math.min(340, width * 0.72);
  const wordHeight = wordWidth * (266 / 864);

  const start = useCallback(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    void SplashScreen.hideAsync().catch(() => undefined);
    setActive(true);
  }, []);

  // Guarantee launch even if image load event is delayed or skipped.
  useEffect(() => {
    const t = setTimeout(start, 180);
    return () => clearTimeout(t);
  }, [start]);

  useEffect(() => {
    if (!active) return;
    const exitDelay = (LETTERS.length - 1) * STAGGER_MS + LETTER_IN_MS + HOLD_MS;
    const totalMs = exitDelay + FADE_OUT_MS;
    const fallback = setTimeout(onDone, totalMs + 120);
    containerOpacity.set(
      withDelay(
        exitDelay,
        withTiming(
          0,
          {
            duration: FADE_OUT_MS,
            easing: Easing.out(Easing.quad),
            reduceMotion: ReduceMotion.System,
          },
          (finished) => {
            if (finished) scheduleOnRN(onDone);
          },
        ),
      ),
    );
    return () => clearTimeout(fallback);
  }, [active, containerOpacity, onDone]);

  const wrapStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.get(),
  }));

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.overlay, wrapStyle]}
      pointerEvents="auto"
      accessibilityLabel="Aluva"
      accessibilityRole="image"
    >
      <Image
        source={require('../../assets/splash-backdrop.jpg')}
        style={StyleSheet.absoluteFill}
        resizeMode="cover"
        onLoadEnd={start}
        accessible={false}
      />
      <View style={{ width: wordWidth, height: wordHeight }}>
        {LETTERS.map((d, i) => (
          <AnimatedGlyph key={i} path={d} index={i} active={active} />
        ))}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: '#141414',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
});
