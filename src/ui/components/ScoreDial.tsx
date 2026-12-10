import { memo, useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';

import { useTheme } from '../theme';
import { Text } from './Text';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export interface ScoreDialProps {
  score: number | null;
  size?: number;
  caption?: string;
  accessibilityLabel?: string;
}

/** 270° ring with the score centred. The ring uses the night accent; band colour lives on the badge. */
export const ScoreDial = memo(function ScoreDial({
  score,
  size = 220,
  caption,
  accessibilityLabel,
}: ScoreDialProps) {
  const t = useTheme();
  const stroke = Math.max(6, size * 0.035);
  const r = (size - stroke) / 2;
  const circumference = 2 * Math.PI * r;
  const arc = circumference * 0.75;
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(
      withTiming((score ?? 0) / 100, {
        duration: 700,
        easing: Easing.out(Easing.cubic),
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [score, progress]);

  const animatedProps = useAnimatedProps(() => ({
    strokeDashoffset: arc * (1 - progress.get()),
  }));

  return (
    <View
      style={{ width: size, height: size }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={
        accessibilityLabel ?? (score == null ? 'No score yet' : `Score ${score} of 100`)
      }
    >
      <Svg width={size} height={size} style={styles.rotate}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={t.hairline}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${arc} ${circumference}`}
          fill="none"
        />
        {score != null && (
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={t.accent}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${arc} ${circumference}`}
            animatedProps={animatedProps}
            fill="none"
          />
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <Text
          variant="display"
          tabular
          maxFontSizeMultiplier={1}
          style={{ fontSize: size * 0.38, lineHeight: size * 0.42, letterSpacing: -size * 0.012 }}
        >
          {score == null ? '–' : Math.round(score)}
        </Text>
        {caption ? (
          <Text variant="label" tone="secondary" maxFontSizeMultiplier={1.2}>
            {caption}
          </Text>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  rotate: { transform: [{ rotate: '135deg' }] },
  center: { alignItems: 'center', justifyContent: 'center' },
});
