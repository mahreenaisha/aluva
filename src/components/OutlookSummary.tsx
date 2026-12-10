import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Outlook } from '@/core/evaluate';
import type { Band, LocalHours, Mode } from '@/core/types';
import { CurveChart, Text, space } from '@/ui';
import { formatWindow } from '@/ui/format';

const RISK_WORD = { low: 'Low risk', elevated: 'Elevated risk', high: 'High risk' } as const;

export function outlookHeadline(mode: Mode, outlook: Outlook, now: LocalHours): string {
  if (mode === 'athlete') {
    const p = outlook.peakWindow;
    if (!p) return 'No training window left before your next sleep.';
    return p.meetsFloor
      ? `Train ${formatWindow(p, now)}`
      : `Best hours left ${formatWindow(p, now)}`;
  }
  const r = outlook.riskWindow;
  if (!r) return 'No duty leg in the next 24 hours.';
  const leg = r.leg.label ? ` on ${r.leg.label}` : '';
  return `Least alert ${formatWindow(r, now)}${leg} · ${RISK_WORD[r.level]}`;
}

export interface OutlookSummaryProps {
  mode: Mode;
  outlook: Outlook;
  now: LocalHours;
  band?: Band;
  height?: number;
  showHeadline?: boolean;
}

export const OutlookSummary = memo(function OutlookSummary({
  mode,
  outlook,
  now,
  band,
  height,
  showHeadline = true,
}: OutlookSummaryProps) {
  const headline = outlookHeadline(mode, outlook, now);
  const marked = mode === 'athlete' ? outlook.peakWindow : outlook.riskWindow;
  const note = marked
    ? mode === 'athlete'
      ? 'Shaded hours are the best time to train. Higher on the line means more alert. The dot is now, and the bar at the bottom is sleep.'
      : 'Shaded hours are when you are least alert. Higher on the line means more alert. The dot is now, and the bar at the bottom is sleep.'
    : 'Higher on the line means more alert. The dot is now, and the bar at the bottom is sleep.';
  return (
    <View style={styles.root}>
      {showHeadline && <Text variant="bodyStrong">{headline}</Text>}
      <CurveChart
        points={outlook.assessment.curve}
        now={now}
        nowBand={band}
        peak={mode === 'athlete' ? outlook.peakWindow : null}
        risk={mode === 'duty' ? outlook.riskWindow : null}
        height={height}
        accessibilityLabel={`Alertness over the next 24 hours. ${headline}`}
      />
      <Text variant="caption" tone="secondary">
        {note}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({ root: { gap: space.sm } });
