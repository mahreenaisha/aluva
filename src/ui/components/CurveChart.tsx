import { memo, useMemo, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import { formatClock } from '@/core/clock';
import type { Band, CurvePoint, TimeWindow } from '@/core/types';

import { font, useTheme } from '../theme';

export interface CurveChartProps {
  points: readonly CurvePoint[];
  now: number;
  nowBand?: Band;
  peak?: TimeWindow | null;
  risk?: TimeWindow | null;
  height?: number;
  accessibilityLabel: string;
}

const PAD = { top: 26, right: 8, bottom: 22, left: 8 };

function WindowMark({
  box,
  color,
  bottom,
}: {
  box: { x0: number; x1: number; label: string; labelX: number };
  color: string;
  bottom: number;
}) {
  const width = Math.max(4, box.x1 - box.x0);
  return (
    <G>
      <Rect
        x={box.x0}
        y={PAD.top}
        width={width}
        height={Math.max(0, bottom - PAD.top)}
        fill={color}
        opacity={0.16}
      />
      <Rect x={box.x0} y={PAD.top} width={width} height={3} fill={color} />
      <SvgText
        x={box.labelX}
        y={15}
        fontSize={12}
        fontFamily={font.medium}
        fill={color}
        textAnchor="middle"
      >
        {box.label}
      </SvgText>
    </G>
  );
}

function clockSpan(w: TimeWindow): string {
  return `${formatClock(w.start)}–${formatClock(w.end)}`;
}

/** Downsample so path cost stays flat on small devices regardless of curve resolution. */
function thin(points: readonly CurvePoint[], maxPoints: number): readonly CurvePoint[] {
  if (points.length <= maxPoints) return points;
  const stride = Math.ceil(points.length / maxPoints);
  const out = points.filter((_, i) => i % stride === 0);
  const last = points[points.length - 1];
  if (last && out[out.length - 1] !== last) out.push(last);
  return out;
}

export const CurveChart = memo(function CurveChart({
  points,
  now,
  nowBand,
  peak,
  risk,
  height = 168,
  accessibilityLabel,
}: CurveChartProps) {
  const t = useTheme();
  const [width, setWidth] = useState(0);

  const geo = useMemo(() => {
    if (width === 0 || points.length < 2) return null;
    const pts = thin(points, Math.max(48, Math.round(width / 4)));
    const t0 = pts[0]!.t;
    const t1 = pts[pts.length - 1]!.t;
    const innerW = width - PAD.left - PAD.right;
    const innerH = height - PAD.top - PAD.bottom;
    const x = (h: number) => PAD.left + ((h - t0) / (t1 - t0)) * innerW;
    const y = (s: number) => PAD.top + (1 - s / 100) * innerH;

    let line = '';
    pts.forEach((p, i) => {
      line += `${i === 0 ? 'M' : 'L'}${x(p.t).toFixed(1)},${y(p.score).toFixed(1)}`;
    });

    const sleeps: { x0: number; x1: number }[] = [];
    let start: number | null = null;
    for (const p of pts) {
      if (p.asleep && start == null) start = p.t;
      if (!p.asleep && start != null) {
        sleeps.push({ x0: x(start), x1: x(p.t) });
        start = null;
      }
    }
    if (start != null) sleeps.push({ x0: x(start), x1: x(t1) });

    const ticks: { x: number; label: string }[] = [];
    for (let h = Math.ceil(t0 / 6) * 6; h <= t1; h += 6) {
      ticks.push({ x: x(h), label: formatClock(h) });
    }

    const nowPoint = pts.reduce((best, p) =>
      Math.abs(p.t - now) < Math.abs(best.t - now) ? p : best,
    );
    const clampX = (h: number) => Math.min(width - PAD.right, Math.max(PAD.left, x(h)));
    const win = (w: TimeWindow | null | undefined) => {
      if (!w || w.end <= t0 || w.start >= t1) return null;
      const x0 = clampX(w.start);
      const x1 = clampX(w.end);
      const label = clockSpan(w);
      const half = Math.min(width / 2 - 8, label.length * 3.4);
      const mid = (x0 + x1) / 2;
      return {
        x0,
        x1,
        label,
        labelX: Math.min(width - 8 - half, Math.max(8 + half, mid)),
      };
    };

    return {
      line,
      sleeps,
      ticks,
      y,
      innerBottom: PAD.top + innerH,
      nowX: x(now),
      nowY: y(nowPoint.score),
      peak: win(peak),
      risk: win(risk),
    };
  }, [width, height, points, now, peak, risk]);

  const marker = nowBand ? t.band[nowBand] : t.text;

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
          {geo.sleeps.map((s, i) => (
            <Rect
              key={`s${i}`}
              x={s.x0}
              y={geo.innerBottom - 6}
              width={Math.max(1, s.x1 - s.x0)}
              height={6}
              rx={2}
              fill={t.accent}
              opacity={0.45}
            />
          ))}
          {geo.peak && <WindowMark box={geo.peak} color={t.accent} bottom={geo.innerBottom} />}
          {geo.risk && <WindowMark box={geo.risk} color={t.band.AMBER} bottom={geo.innerBottom} />}
          <Path d={geo.line} stroke={t.accent} strokeWidth={2} fill="none" strokeLinejoin="round" />
          <Line
            x1={geo.nowX}
            x2={geo.nowX}
            y1={PAD.top}
            y2={geo.innerBottom}
            stroke={marker}
            strokeWidth={1}
            opacity={0.45}
          />
          <Circle cx={geo.nowX} cy={geo.nowY} r={5} fill={marker} stroke={t.bg} strokeWidth={2} />
          <SvgText
            x={geo.nowX > width - 40 ? geo.nowX - 8 : geo.nowX + 8}
            y={Math.max(PAD.top + 12, geo.nowY - 8)}
            fontSize={11}
            fontFamily={font.medium}
            fill={marker}
            textAnchor={geo.nowX > width - 40 ? 'end' : 'start'}
          >
            Now
          </SvgText>
          {geo.ticks.map((tick) => (
            <SvgText
              key={tick.label + tick.x}
              x={tick.x}
              y={height - 5}
              fontSize={11}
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
