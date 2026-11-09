import React from 'react';
import { View, Text } from 'react-native';
import { useTheme } from '../../theme/index';

export type BadgeVariant = 'success' | 'error' | 'warning' | 'info' | 'neutral';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps {
  label: string;
  variant?: BadgeVariant;
  size?: BadgeSize;
}

export function Badge({ label, variant = 'neutral', size = 'md' }: BadgeProps) {
  const { colors, typography, spacing, radius } = useTheme();

  const palette: Record<BadgeVariant, { bg: string; text: string }> = {
    success: { bg: colors.status.successSubtle, text: colors.status.success },
    error:   { bg: colors.status.errorSubtle,   text: colors.status.error },
    warning: { bg: colors.status.warningSubtle,  text: colors.status.warning },
    info:    { bg: colors.primary.subtle,         text: colors.primary.default },
    neutral: { bg: colors.background.secondary,   text: colors.text.secondary },
  };

  const { bg, text } = palette[variant];
  const isSmall = size === 'sm';

  return (
    <View
      style={{
        backgroundColor: bg,
        borderRadius: radius.full,
        paddingHorizontal: isSmall ? spacing[1.5] : spacing[2],
        paddingVertical: isSmall ? 2 : 4,
        alignSelf: 'flex-start',
      }}
    >
      <Text
        style={{
          color: text,
          fontSize: isSmall ? typography.fontSize.xs : typography.fontSize.sm,
          fontFamily: typography.fontFamily.semiBold,
        }}
      >
        {label}
      </Text>
    </View>
  );
}
