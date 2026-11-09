import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/index';
import { BaseButton, type BaseButtonProps } from './BaseButton';

export interface SecondaryButtonProps extends Omit<BaseButtonProps, 'backgroundColor' | 'children'> {
  title: string;
}

export function SecondaryButton({ title, size = 'md', ...rest }: SecondaryButtonProps) {
  const { colors, typography } = useTheme();

  return (
    <BaseButton size={size} backgroundColor={colors.background.card} accessibilityLabel={title} {...rest}>
      <Text
        style={[
          styles.label,
          {
            color: colors.primary.default,
            fontSize: size === 'sm' ? typography.fontSize.sm : size === 'lg' ? typography.fontSize.lg : typography.fontSize.base,
            fontFamily: typography.fontFamily.semiBold,
          },
        ]}
      >
        {title}
      </Text>
    </BaseButton>
  );
}

const styles = StyleSheet.create({ label: { textAlign: 'center' } });
