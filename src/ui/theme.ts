import { useColorScheme, type TextStyle } from 'react-native';

import type { Band } from '@/core/types';

export interface Palette {
  scheme: 'light' | 'dark';
  bg: string;
  surface: string;
  surfacePressed: string;
  text: string;
  textSecondary: string;
  textTertiary: string;
  hairline: string;
  primary: string;
  onPrimary: string;
  /** Night blue used for the wordmark, charts, and the score ring. */
  accent: string;
  stimulus: string;
  testBg: string;
  band: Record<Band, string>;
  bandTint: Record<Band, string>;
}

const light: Palette = {
  scheme: 'light',
  bg: '#F6F3EE',
  surface: '#EBE6DE',
  surfacePressed: '#E0D9CE',
  text: '#1E1A16',
  textSecondary: '#6A6158',
  textTertiary: '#9A8F84',
  hairline: '#DDD4C8',
  primary: '#243044',
  onPrimary: '#F6F3EE',
  accent: '#3D5A80',
  stimulus: '#0D0D0D',
  testBg: '#FFFFFF',
  band: { GREEN: '#2F7A56', AMBER: '#A56B1F', RED: '#B23B30' },
  bandTint: { GREEN: '#E5F0E8', AMBER: '#F6EDDC', RED: '#F6E6E2' },
};

const dark: Palette = {
  scheme: 'dark',
  bg: '#10141C',
  surface: '#1A2030',
  surfacePressed: '#242B3C',
  text: '#EDE6DA',
  textSecondary: '#B3AA9E',
  textTertiary: '#7A736A',
  hairline: '#2C3344',
  primary: '#E4D3B0',
  onPrimary: '#1A160F',
  accent: '#9BB4D8',
  stimulus: '#0D0D0D',
  testBg: '#FFFFFF',
  band: { GREEN: '#7DCAA0', AMBER: '#E2B15A', RED: '#E07A6A' },
  bandTint: { GREEN: '#15241C', AMBER: '#2A2214', RED: '#2C1816' },
};

export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { sm: 8, md: 12, lg: 16, pill: 999 } as const;
export const layout = { maxContentWidth: 560, minTouch: 48, gutter: 20 } as const;

export const font = {
  regular: 'Inter-Regular',
  medium: 'Inter-Medium',
  semibold: 'Inter-SemiBold',
} as const;

export type TextVariant =
  | 'display'
  | 'score'
  | 'title'
  | 'heading'
  | 'body'
  | 'bodyStrong'
  | 'label'
  | 'caption'
  | 'overline';

export const type: Record<TextVariant, TextStyle> = {
  display: { fontFamily: font.semibold, fontSize: 96, lineHeight: 100, letterSpacing: -3 },
  score: { fontFamily: font.semibold, fontSize: 40, lineHeight: 44, letterSpacing: -1 },
  title: { fontFamily: font.semibold, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  heading: { fontFamily: font.semibold, fontSize: 19, lineHeight: 26, letterSpacing: -0.2 },
  body: { fontFamily: font.regular, fontSize: 16, lineHeight: 23 },
  bodyStrong: { fontFamily: font.medium, fontSize: 16, lineHeight: 23 },
  label: { fontFamily: font.medium, fontSize: 14, lineHeight: 19 },
  caption: { fontFamily: font.regular, fontSize: 13, lineHeight: 18 },
  overline: { fontFamily: font.medium, fontSize: 12, lineHeight: 16, letterSpacing: 0.4 },
};

export function useTheme(): Palette {
  return useColorScheme() === 'dark' ? dark : light;
}

export const palettes = { light, dark };
