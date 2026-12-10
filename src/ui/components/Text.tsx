import { forwardRef, memo, type ComponentRef } from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import type { Band } from '@/core/types';

import { type, useTheme, type TextVariant } from '../theme';

export type Tone = 'primary' | 'secondary' | 'tertiary' | 'inverse' | Band;

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  tone?: Tone;
  tabular?: boolean;
  align?: TextStyle['textAlign'];
}

const TABULAR: TextStyle['fontVariant'] = ['tabular-nums'];

export const Text = memo(
  forwardRef<ComponentRef<typeof RNText>, TextProps>(function Text(
    { variant = 'body', tone = 'primary', tabular, align, style, maxFontSizeMultiplier, ...rest },
    ref,
  ) {
    const t = useTheme();
    const color =
      tone === 'primary'
        ? t.text
        : tone === 'secondary'
          ? t.textSecondary
          : tone === 'tertiary'
            ? t.textTertiary
            : tone === 'inverse'
              ? t.onPrimary
              : t.band[tone];
    return (
      <RNText
        ref={ref}
        {...rest}
        maxFontSizeMultiplier={maxFontSizeMultiplier}
        style={[
          type[variant],
          { color },
          tabular && { fontVariant: TABULAR },
          align && { textAlign: align },
          style,
        ]}
      />
    );
  }),
);
