import { memo, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { layout, space, useTheme } from '../theme';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export const Divider = memo(function Divider({ inset = 0 }: { inset?: number }) {
  const t = useTheme();
  return (
    <View
      style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.hairline, marginLeft: inset }}
    />
  );
});

export interface ScreenProps {
  children: ReactNode;
  scroll?: boolean;
  footer?: ReactNode;
  header?: ReactNode;
  contentStyle?: ViewStyle;
  /** Skip the home-indicator inset. Tab screens sit above a bar that already includes it. */
  insetBottom?: boolean;
}

/** Safe-area aware page with content capped at a readable width on tablets. */
export function Screen({
  children,
  scroll = true,
  footer,
  header,
  contentStyle,
  insetBottom = true,
}: ScreenProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const body = <View style={[styles.content, contentStyle]}>{children}</View>;
  return (
    <View style={[styles.root, { backgroundColor: t.bg, paddingTop: insets.top }]}>
      {header}
      {scroll ? (
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            !footer && { paddingBottom: (insetBottom ? insets.bottom : 0) + space.xl },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {body}
        </ScrollView>
      ) : (
        <View style={styles.flex}>{body}</View>
      )}
      {footer && (
        <View
          style={[
            styles.footer,
            { paddingBottom: Math.max(insets.bottom, space.lg), backgroundColor: t.bg },
          ]}
        >
          <View style={styles.footerInner}>{footer}</View>
        </View>
      )}
    </View>
  );
}

export interface HeaderProps {
  title?: string;
  onBack?: () => void;
  left?: ReactNode;
  right?: ReactNode;
}

export function Header({ title, onBack, left, right }: HeaderProps) {
  return (
    <View style={styles.header}>
      <View style={styles.headerSide}>
        {onBack ? <IconButton icon="chevron-left" label="Back" onPress={onBack} /> : left}
      </View>
      {title != null ? (
        <Text
          variant="bodyStrong"
          numberOfLines={1}
          style={styles.headerTitle}
          accessibilityRole="header"
        >
          {title}
        </Text>
      ) : (
        <View style={styles.headerTitle} />
      )}
      <View style={[styles.headerSide, styles.headerRight]}>{right}</View>
    </View>
  );
}

export interface IconButtonProps {
  icon: IconName;
  label: string;
  onPress: () => void;
  color?: string;
}

export const IconButton = memo(function IconButton({
  icon,
  label,
  onPress,
  color,
}: IconButtonProps) {
  const t = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => [styles.iconButton, pressed && { backgroundColor: t.surface }]}
    >
      <Icon name={icon} color={color} />
    </Pressable>
  );
});

export interface RowProps {
  label: string;
  /** Replaces the label text when a row needs a tappable word. `label` stays the accessibility name. */
  labelNode?: ReactNode;
  value?: string;
  detail?: ReactNode;
  onPress?: () => void;
  right?: ReactNode;
  tone?: 'primary' | 'secondary';
}

export const Row = memo(function Row({
  label,
  labelNode,
  value,
  detail,
  onPress,
  right,
  tone,
}: RowProps) {
  const t = useTheme();
  const detailText = typeof detail === 'string' ? detail : undefined;
  const content = (
    <>
      <View style={styles.rowText}>
        {labelNode ?? (
          <Text variant="body" tone={tone}>
            {label}
          </Text>
        )}
        {detailText != null ? (
          <Text variant="caption" tone="secondary">
            {detailText}
          </Text>
        ) : (
          detail
        )}
      </View>
      {value != null && (
        <Text variant="body" tone="secondary" tabular>
          {value}
        </Text>
      )}
      {right}
      {onPress && !right && <Icon name="chevron-right" size={18} color={t.textTertiary} />}
    </>
  );
  if (!onPress) {
    const group = labelNode == null && (detail == null || typeof detail === 'string');
    return (
      <View
        style={styles.row}
        accessible={group}
        accessibilityLabel={
          group ? [label, value, detailText].filter(Boolean).join(', ') : undefined
        }
      >
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[label, value].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: t.surface }]}
    >
      {content}
    </Pressable>
  );
});

export function Section({
  title,
  children,
  aside,
}: {
  title?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <View style={styles.section}>
      {(title || aside) && (
        <View style={styles.sectionHead}>
          {title ? (
            <Text variant="overline" tone="secondary" accessibilityRole="header">
              {title}
            </Text>
          ) : (
            <View />
          )}
          {aside}
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center' },
  content: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    paddingHorizontal: layout.gutter,
    flexGrow: 1,
    alignSelf: 'center',
  },
  footer: { alignItems: 'center', paddingTop: space.md },
  footerInner: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    paddingHorizontal: layout.gutter,
    gap: space.sm,
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.sm,
    width: '100%',
    maxWidth: layout.maxContentWidth + space.lg,
    alignSelf: 'center',
  },
  headerSide: { width: 96, flexDirection: 'row', alignItems: 'center' },
  headerRight: { justifyContent: 'flex-end' },
  headerTitle: { flex: 1, textAlign: 'center' },
  iconButton: {
    width: layout.minTouch,
    height: layout.minTouch,
    borderRadius: layout.minTouch / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.md,
  },
  rowText: { flex: 1, gap: 2 },
  section: { marginTop: space.xxl, gap: space.xs },
  sectionHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: space.xs,
  },
});
