import * as Haptics from 'expo-haptics';
import { memo, useCallback, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';

import { layout, palettes, radius, space, useTheme } from '../theme';
import { Text } from './Text';

export interface ButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'lg' | 'md';
  disabled?: boolean;
  loading?: boolean;
  haptic?: boolean;
  icon?: ReactNode;
  /** Forces a palette, for controls on surfaces that ignore the system theme (camera, test screen). */
  palette?: 'light' | 'dark';
  accessibilityHint?: string;
  style?: ViewStyle;
  testID?: string;
}

export const Button = memo(function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'lg',
  disabled,
  loading,
  haptic = true,
  icon,
  palette,
  accessibilityHint,
  style,
  testID,
}: ButtonProps) {
  const theme = useTheme();
  const t = palette ? palettes[palette] : theme;
  const inactive = disabled || loading;

  const handlePress = useCallback(() => {
    if (haptic) void Haptics.selectionAsync().catch(() => undefined);
    onPress();
  }, [haptic, onPress]);

  const fg = variant === 'primary' ? t.onPrimary : t.text;

  return (
    <Pressable
      testID={testID}
      onPress={handlePress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      hitSlop={size === 'md' ? 4 : 0}
      style={({ pressed }) => [
        styles.base,
        size === 'lg' ? styles.lg : styles.md,
        variant === 'primary' && { backgroundColor: t.primary },
        variant === 'secondary' && {
          borderColor: t.hairline,
          borderWidth: StyleSheet.hairlineWidth * 2,
          backgroundColor: pressed ? t.surfacePressed : 'transparent',
        },
        variant === 'ghost' && { backgroundColor: pressed ? t.surface : 'transparent' },
        variant === 'primary' && pressed && styles.pressed,
        inactive && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.content}>
          {icon}
          <Text variant="bodyStrong" style={{ color: fg }} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: space.xl,
  },
  lg: { minHeight: 54 },
  md: { minHeight: layout.minTouch - 4, paddingHorizontal: space.lg },
  content: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  pressed: { opacity: 0.82 },
  disabled: { opacity: 0.4 },
});
