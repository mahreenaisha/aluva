import { memo, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';

import { fromLocalHours } from '@/core/clock';
import { font, useTheme } from '@/ui';

import type { HistoryDay } from './historySummary';

export interface HistoryChartProps {
  days: readonly HistoryDay[];
  height?: number;
  accessibilityLabel: string;
}

const PAD = { top: 12, right: 18, bottom: 22, left: 26 };
const WEEKDAY = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const SHORT_DATE = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });

function dayTick(day: number, isToday: boolean, compact: boolean): string {
  if (isToday) return 'Today';
  const date = fromLocalHours(day * 24 + 12);
  return compact ? WEEKDAY.format(date) : SHORT_DATE.format(date);
}

/** Daily readiness trend with 50/75 band threshold guides, per-day colored points, and date axis. */
export const HistoryChart = memo(function HistoryChart({
  days,
  height = 132,
  accessibilityLabel,
}: HistoryChartProps) {
  const t = useTheme();
  const [width, setWidth] = useState(0);

  const geo = useMemo(() => {
    if (width === 0 || days.length < 2) return null;
    const innerW = width - PAD.left - PAD.right;
    const innerH = height - PAD.top - PAD.bottom;
    const x = (i: number) => PAD.left + (i / (days.length - 1)) * innerW;
    const y = (s: number) => PAD.top + (1 - Math.max(0, Math.min(100, s)) / 100) * innerH;

    let solid = '';
    let pen = false;
    let lastX: number | null = null;
    let lastY: number | null = null;
    const gaps: { x1: number; y1: number; x2: number; y2: number }[] = [];

    days.forEach((d, i) => {
      if (d.score == null) {
        pen = false;
        return;
      }
      const cx = x(i);
      const cy = y(d.score);
      if (!pen && lastX != null && lastY != null) {
        gaps.push({ x1: lastX, y1: lastY, x2: cx, y2: cy });
      }
      solid += `${pen ? 'L' : 'M'}${cx.toFixed(1)},${cy.toFixed(1)}`;
      pen = true;
      lastX = cx;
      lastY = cy;
    });

    const compact = days.length <= 7;
    const lastIdx = days.length - 1;
    const tickIndices = compact
      ? days.map((_, i) => i)
      : [0, Math.round(lastIdx / 3), Math.round((lastIdx * 2) / 3), lastIdx];

    const ticks = tickIndices.map((i) => ({
      x: x(i),
      label: dayTick(days[i]!.day, i === lastIdx, compact),
    }));

    const points = days
      .map((d, i) =>
        d.score != null && d.band != null
          ? { cx: x(i), cy: y(d.score), band: d.band, latest: i === lastIdx || days.slice(i + 1).every((n) => n.score == null) }
          : null,
      )
      .filter((p): p is NonNullable<typeof p> => p != null);

    return {
      solid,
      gaps,
      ticks,
      points,
      y,
      compact,
      bottomY: PAD.top + innerH,
    };
  }, [width, height, days]);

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
          {[75, 50].map((v) => (
            <Line
              key={v}
              x1={PAD.left}
              x2={width - PAD.right}
              y1={geo.y(v)}
              y2={geo.y(v)}
              stroke={t.hairline}
              strokeDasharray="3 4"
              strokeWidth={1}
            />
          ))}
          {[75, 50].map((v) => (
            <SvgText
              key={`lbl-${v}`}
              x={PAD.left - 6}
              y={geo.y(v) + 3.5}
              fontSize={10}
              fontFamily={font.regular}
              fill={t.textTertiary}
              textAnchor="end"
            >
              {v}
            </SvgText>
          ))}
          <Line
            x1={PAD.left}
            x2={width - PAD.right}
            y1={geo.bottomY}
            y2={geo.bottomY}
            stroke={t.hairline}
            strokeWidth={1}
          />
          {geo.gaps.map((g, idx) => (
            <Line
              key={`g-${idx}`}
              x1={g.x1}
              y1={g.y1}
              x2={g.x2}
              y2={g.y2}
              stroke={t.hairline}
              strokeDasharray="3 4"
              strokeWidth={1.4}
            />
          ))}
          {geo.solid.length > 0 && (
            <Path d={geo.solid} stroke={t.accent} strokeWidth={2} fill="none" strokeLinejoin="round" />
          )}
          {geo.points.map((p, idx) => (
            <Circle
              key={`p-${idx}`}
              cx={p.cx}
              cy={p.cy}
              r={geo.compact || p.latest ? 4.5 : 3}
              fill={t.band[p.band]}
              stroke={t.surface}
              strokeWidth={1.5}
            />
          ))}
          {geo.ticks.map((tick, idx) => (
            <SvgText
              key={`t-${idx}`}
              x={tick.x}
              y={height - 4}
              fontSize={10}
              fontFamily={font.regular}
              fill={t.textTertiary}
              textAnchor="middle"
            >
              {tick.label}
            </SvgText>
          ))}
        </Svg>
      )}
    </View>
  );
});
