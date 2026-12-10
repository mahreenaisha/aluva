import { memo } from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

import { useTheme } from '../theme';

export type IconName =
  | 'chevron-left'
  | 'chevron-right'
  | 'home'
  | 'close'
  | 'settings'
  | 'history'
  | 'plus'
  | 'minus'
  | 'camera'
  | 'camera-off'
  | 'calendar'
  | 'sparkle'
  | 'check'
  | 'info'
  | 'help'
  | 'lock';

const PATHS: Record<IconName, string> = {
  'chevron-left': 'M15 5l-7 7 7 7',
  'chevron-right': 'M9 5l7 7-7 7',
  home: 'M4.5 20V11L12 4.5 19.5 11V20h-5.2v-6H9.7V20H4.5z',
  close: 'M6 6l12 12M18 6L6 18',
  settings:
    'M12 8.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7.6 7.6 0 01-2 1.2l-.3 2h-4l-.3-2a7.6 7.6 0 01-2-1.2l-1.9.7-2-3.4 1.6-1.2a7.7 7.7 0 010-2.4L3 9.9l2-3.4 1.9.7a7.6 7.6 0 012-1.2l.3-2h4l.3 2a7.6 7.6 0 012 1.2l1.9-.7 2 3.4-1.6 1.2a7.7 7.7 0 010 2.4z',
  history: 'M3.5 12a8.5 8.5 0 102.5-6M3.5 4v4h4M12 7.5V12l3 2',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  camera: 'M4 8h3l2-2.5h6L17 8h3v11H4zM12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z',
  'camera-off': 'M4 8h3l2-2.5h6L17 8h3v11H4zM3 3l18 18',
  calendar: 'M4.5 6h15v14h-15zM4.5 10h15M8.5 3.5v4M15.5 3.5v4',
  sparkle: 'M12 3.5l2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2z',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  info: 'M12 11v6M12 7.5v.5',
  help: 'M9.4 9.3a2.7 2.7 0 115.1 1.3c0 1.8-2.5 2-2.5 3.6M12 17.4v.5',
  lock: 'M7 11V8a5 5 0 0110 0v3M6 11h12a1 1 0 011 1v7a1 1 0 01-1 1H6a1 1 0 01-1-1v-7a1 1 0 011-1z',
};

export interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}

export const Icon = memo(function Icon({ name, size = 22, color, strokeWidth = 1.7 }: IconProps) {
  const t = useTheme();
  const stroke = color ?? t.text;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" accessible={false}>
      {(name === 'info' || name === 'help') && (
        <Circle cx={12} cy={12} r={9} stroke={stroke} strokeWidth={strokeWidth} />
      )}
      <Path
        d={PATHS[name]}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
});
