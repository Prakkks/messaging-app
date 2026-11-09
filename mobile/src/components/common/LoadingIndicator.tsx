import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/index';

export interface LoadingIndicatorProps {
  size?: 'small' | 'large';
  fullscreen?: boolean;
  label?: string;
}

export function LoadingIndicator({ size = 'large', fullscreen = false, label }: LoadingIndicatorProps) {
  const { colors, typography, spacing } = useTheme();

  const inner = (
    <View style={styles.inner}>
      <ActivityIndicator size={size} color={colors.primary.default} />
      {label ? (
        <Text style={{ color: colors.text.muted, fontSize: typography.fontSize.sm, fontFamily: typography.fontFamily.regular, marginTop: spacing[2] }}>
          {label}
        </Text>
      ) : null}
    </View>
  );

  if (!fullscreen) return inner;

  return (
    <View style={[StyleSheet.absoluteFill, styles.fullscreen, { backgroundColor: colors.background.overlay }]}>
      {inner}
    </View>
  );
}

const styles = StyleSheet.create({
  inner: { alignItems: 'center', justifyContent: 'center', padding: 16 },
  fullscreen: { alignItems: 'center', justifyContent: 'center', zIndex: 999 },
});
