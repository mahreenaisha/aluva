import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon, Text, font, layout, space, useTheme, type IconName } from '@/ui';

const ICONS: Record<string, IconName> = {
  index: 'home',
  schedule: 'calendar',
  history: 'history',
};

/** Bottom navigation across Home, Schedule, and History. */
export function AppTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: BottomTabBarProps) {
  const t = useTheme();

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
    paddingTop: space.xs,
  },
  inner: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: layout.gutter,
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
