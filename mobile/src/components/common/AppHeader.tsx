import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../../theme/index';

export interface HeaderAction {
  icon?: React.ReactNode;
  label?: string;
  onPress: () => void;
}

export interface AppHeaderProps {
  title: string;
  subtitle?: string;
  leftAction?: HeaderAction;
  rightAction?: HeaderAction;
}

export function AppHeader({ title, subtitle, leftAction, rightAction }: AppHeaderProps) {
  const { colors, typography, spacing, shadows } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: insets.top + spacing[2],
          paddingBottom: spacing[3],
          paddingHorizontal: spacing[4],
          backgroundColor: colors.background.primary,
          borderBottomWidth: 1,
          borderBottomColor: colors.border.default,
          ...shadows.xs,
        },
      ]}
    >
      {/* Left slot */}
      <View style={styles.side}>
        {leftAction ? (
          <View
            accessible
            accessibilityRole="button"
            accessibilityLabel={leftAction.label}
            onTouchEnd={leftAction.onPress}
            style={styles.actionHit}
          >
            {leftAction.icon}
          </View>
        ) : null}
      </View>

      {/* Center */}
      <View style={styles.center}>
        <Text
          style={{
            color: colors.text.primary,
            fontSize: typography.fontSize.md,
            fontFamily: typography.fontFamily.semiBold,
            textAlign: 'center',
          }}
          numberOfLines={1}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            style={{
              color: colors.text.muted,
              fontSize: typography.fontSize.xs,
              fontFamily: typography.fontFamily.regular,
              textAlign: 'center',
            }}
            numberOfLines={1}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>

      {/* Right slot */}
      <View style={styles.side}>
        {rightAction ? (
          <View
            accessible
            accessibilityRole="button"
            accessibilityLabel={rightAction.label}
            onTouchEnd={rightAction.onPress}
            style={[styles.actionHit, styles.alignRight]}
          >
            {rightAction.icon}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center' },
  side: { width: 48, justifyContent: 'center' },
  center: { flex: 1 },
  actionHit: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  alignRight: { alignItems: 'flex-end' },
});
