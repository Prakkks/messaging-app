import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '../../theme/index';

export interface DividerProps {
  label?: string;
  orientation?: 'horizontal' | 'vertical';
  color?: string;
}

export function Divider({ label, orientation = 'horizontal', color }: DividerProps) {
  const { colors, spacing, typography } = useTheme();
  const lineColor = color ?? colors.border.default;

  if (orientation === 'vertical') {
    return <View style={{ width: 1, backgroundColor: lineColor, alignSelf: 'stretch' }} />;
  }

  if (label) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginVertical: spacing[2] }}>
        <View style={{ flex: 1, height: 1, backgroundColor: lineColor }} />
        <Text style={{ color: colors.text.muted, fontSize: typography.fontSize.xs, fontFamily: typography.fontFamily.medium }}>
          {label}
        </Text>
        <View style={{ flex: 1, height: 1, backgroundColor: lineColor }} />
      </View>
    );
  }

  return <View style={{ height: 1, backgroundColor: lineColor, marginVertical: spacing[2] }} />;
}
