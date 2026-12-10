import { memo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Band } from '@/core/types';

import { radius, space, useTheme } from '../theme';
import { Text } from './Text';

const BAND_WORD: Record<Band, string> = { GREEN: 'Green', AMBER: 'Amber', RED: 'Red' };

export interface BandBadgeProps {
  band: Band;
  label?: string;
  size?: 'md' | 'lg';
  style?: StyleProp<ViewStyle>;
}

export const BandBadge = memo(function BandBadge({ band, label, size = 'md', style }: BandBadgeProps) {
  const t = useTheme();
  const text = label ?? BAND_WORD[band];
  return (
    <View
      accessible
      accessibilityLabel={`${BAND_WORD[band]} band${label ? `, ${label}` : ''}`}
      style={[
        styles.badge,
        size === 'lg' && styles.lg,
        { backgroundColor: t.bandTint[band] },
        style,
      ]}
    >
      <View style={[styles.dot, { backgroundColor: t.band[band] }]} />
      <Text variant={size === 'lg' ? 'bodyStrong' : 'label'} tone={band}>
        {text}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.xs + 1,
    borderRadius: radius.pill,
  },
  lg: { paddingHorizontal: space.lg, paddingVertical: space.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
