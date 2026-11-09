import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/index';
import { BaseButton, type BaseButtonProps } from './BaseButton';

export interface PrimaryButtonProps extends Omit<BaseButtonProps, 'children'> {
  title: string;
}

export function PrimaryButton({ title, size = 'md', ...rest }: PrimaryButtonProps) {
  const { colors, typography } = useTheme();

  return (
    <BaseButton size={size} backgroundColor={colors.primary.default} accessibilityLabel={title} {...rest}>
      <Text
        style={[
          styles.label,
          {
            color: colors.primary.contrast,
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
