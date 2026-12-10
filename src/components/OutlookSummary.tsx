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
      ? `Peak window ${formatWindow(p, now)}`
      : `Best available ${formatWindow(p, now)} (below ideal)`;
  }
  const r = outlook.riskWindow;
  if (!r) return 'No duty leg in the next 24 hours.';
  const leg = r.leg.label ? ` on ${r.leg.label}` : '';
  return `Lowest alertness ${formatWindow(r, now)}${leg} · ${RISK_WORD[r.level]}`;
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
  return (
    <View style={styles.root}>
      <CurveChart
        points={outlook.assessment.curve}
        now={now}
        nowBand={band}
        peak={mode === 'athlete' ? outlook.peakWindow : null}
        risk={mode === 'duty' ? outlook.riskWindow : null}
        height={height}
        accessibilityLabel={`Alertness curve for the next 24 hours. ${headline}`}
      />
      {showHeadline && (
        <Text variant="label" tone="secondary">
          {headline}
        </Text>
      )}
      <Text variant="caption" tone="tertiary">
        Higher is fresher. The dot is now. The bar along the bottom is sleep.
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({ root: { gap: space.sm } });
