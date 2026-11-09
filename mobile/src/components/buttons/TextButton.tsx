import React from 'react';
import { Text, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/index';
import { BaseButton, type BaseButtonProps } from './BaseButton';

export interface TextButtonProps extends Omit<BaseButtonProps, 'backgroundColor' | 'children'> {
  title: string;
  color?: string;
}

export function TextButton({ title, size = 'md', color, ...rest }: TextButtonProps) {
  const { colors, typography } = useTheme();

  return (
    <BaseButton
      size={size}
      backgroundColor="transparent"
      accessibilityLabel={title}
      style={styles.noPadding}
      {...rest}
    >
      <Text
        style={{
          color: color ?? colors.text.link,
          fontSize: size === 'sm' ? typography.fontSize.sm : size === 'lg' ? typography.fontSize.lg : typography.fontSize.base,
          fontFamily: typography.fontFamily.medium,
          textDecorationLine: 'none',
        }}
      >
        {title}
      </Text>
    </BaseButton>
  );
}

const styles = StyleSheet.create({ noPadding: { minWidth: 0, paddingHorizontal: 0 } });
