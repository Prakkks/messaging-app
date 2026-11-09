import React from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '../../theme/index';

export interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  shadow?: boolean;
  padding?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Card({ children, onPress, shadow = true, padding = true, style, accessibilityLabel }: CardProps) {
  const { colors, radius, spacing, shadows } = useTheme();

  const base: ViewStyle = {
    backgroundColor: colors.background.card,
    borderRadius: radius.lg,
    padding: padding ? spacing[4] : 0,
    ...(shadow ? shadows.md : {}),
  };

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [base, { opacity: pressed ? 0.85 : 1 }, style]}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={[base, style]}>{children}</View>;
}
