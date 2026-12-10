import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { useApp } from '@/state/appStore';
import { Button, Icon, Text, font, layout, space, useTheme, type IconName } from '@/ui';

const ICONS: Record<string, IconName> = {
  index: 'home',
  schedule: 'calendar',
  history: 'history',
};

/** Check action above Home, Schedule, and History. */
export function AppTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const t = useTheme();
  const demo = useApp((s) => s.activePresetId != null);

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: t.bg,
          borderTopColor: t.hairline,
          paddingBottom: Math.max(insets.bottom, space.sm),
        },
      ]}
    >
      <View style={styles.inner}>
        <Button
          label="Check in"
          onPress={() => router.push('/check/precheck')}
          accessibilityHint={
            demo ? 'Opens the demo check instructions' : 'Opens the check instructions'
          }
        />
        <View style={styles.tabs} accessibilityRole="tablist">
          {state.routes.map((route, index) => {
            const icon = ICONS[route.name];
            if (!icon) return null;
            const focused = state.index === index;
            const label = descriptors[route.key]?.options.title ?? route.name;
            const color = focused ? t.accent : t.textTertiary;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                onPress={() => {
                  const event = emitter.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
                  if (!focused && !event.defaultPrevented) navigateToTab(route.key);
                }}
                style={styles.tab}
              >
                <Icon name={icon} size={22} color={color} strokeWidth={focused ? 2 : 1.6} />
                <Text
                  variant="caption"
                  style={{ color, fontFamily: focused ? font.medium : font.regular }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: space.md,
  },
  inner: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: layout.gutter,
    gap: space.xs,
  },
  tabs: { flexDirection: 'row' },
  tab: {
    flex: 1,
    minHeight: layout.minTouch,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
});
