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
  stimulus: string;
  testBg: string;
  band: Record<Band, string>;
  bandTint: Record<Band, string>;
}

const light: Palette = {
  scheme: 'light',
  bg: '#FFFFFF',
  surface: '#F4F4F5',
  surfacePressed: '#E8E8EA',
  text: '#0D0D0D',
  textSecondary: '#5E5E66',
  textTertiary: '#9A9AA1',
  hairline: '#E4E4E7',
  primary: '#0D0D0D',
  onPrimary: '#FFFFFF',
  stimulus: '#0D0D0D',
  testBg: '#FFFFFF',
  band: { GREEN: '#2F7D53', AMBER: '#A86A12', RED: '#B23B30' },
  bandTint: { GREEN: '#EAF4EE', AMBER: '#F8F0E3', RED: '#F8E9E7' },
};

const dark: Palette = {
  scheme: 'dark',
  bg: '#000000',
  surface: '#141416',
  surfacePressed: '#1F1F22',
  text: '#EDEDED',
  textSecondary: '#A3A3AA',
  textTertiary: '#6B6B72',
  hairline: '#26262A',
  primary: '#EDEDED',
  onPrimary: '#000000',
  stimulus: '#0D0D0D',
  testBg: '#FFFFFF',
  band: { GREEN: '#62B786', AMBER: '#D9A54C', RED: '#E0705F' },
  bandTint: { GREEN: '#10231A', AMBER: '#2A2010', RED: '#2C1512' },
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
