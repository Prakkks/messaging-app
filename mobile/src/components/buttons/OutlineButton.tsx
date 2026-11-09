import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/index';
import { BaseButton, type BaseButtonProps } from './BaseButton';

export interface OutlineButtonProps extends Omit<BaseButtonProps, 'backgroundColor' | 'borderColor' | 'borderWidth' | 'children'> {
  title: string;
}

export function OutlineButton({ title, size = 'md', ...rest }: OutlineButtonProps) {
  const { colors, typography } = useTheme();

  return (
    <BaseButton
      size={size}
      backgroundColor="transparent"
      borderColor={colors.primary.default}
      borderWidth={1.5}
      accessibilityLabel={title}
      {...rest}
    >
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
