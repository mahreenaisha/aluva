import { memo, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '../theme';

export interface SparklineProps {
  values: readonly (number | null)[];
  /** Index highlighted with a dot (e.g. "now" or the latest session). */
  markIndex?: number;
  markColor?: string;
  height?: number;
  min?: number;
  max?: number;
  accessibilityLabel: string;
}

export const Sparkline = memo(function Sparkline({
  values,
  markIndex,
  markColor,
  height = 44,
  min = 0,
  max = 100,
  accessibilityLabel,
}: SparklineProps) {
  const t = useTheme();
  const [width, setWidth] = useState(0);

  const geo = useMemo(() => {
    if (width === 0 || values.length < 2) return null;
    const pad = 5;
    const x = (i: number) => pad + (i / (values.length - 1)) * (width - pad * 2);
    const y = (v: number) => pad + (1 - (v - min) / (max - min || 1)) * (height - pad * 2);
    let d = '';
    let pen = false;
    values.forEach((v, i) => {
      if (v == null) {
        pen = false;
        return;
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    const mv = markIndex != null ? values[markIndex] : null;
    const mark = mv != null && markIndex != null ? { cx: x(markIndex), cy: y(mv) } : null;
    return { d, mark };
  }, [width, height, values, markIndex, min, max]);

  return (
    <View
      style={{ height }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      {geo && (
        <Svg width={width} height={height}>
          <Path d={geo.d} stroke={t.accent} strokeWidth={1.6} fill="none" strokeLinejoin="round" />
          {geo.mark && (
            <Circle
              cx={geo.mark.cx}
              cy={geo.mark.cy}
              r={4}
              fill={markColor ?? t.text}
              stroke={t.bg}
              strokeWidth={1.5}
            />
          )}
        </Svg>
      )}
    </View>
  );
});
