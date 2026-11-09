import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';
import { BaseButton, type BaseButtonProps, type ButtonSize } from './BaseButton';

type IoniconsName = keyof typeof Ionicons.glyphMap;

export interface IconButtonProps extends Omit<BaseButtonProps, 'children' | 'size'> {
  icon: IoniconsName;
  size?: ButtonSize;
  variant?: 'filled' | 'ghost' | 'outline';
  iconColor?: string;
}

const ICON_SIZE: Record<ButtonSize, number> = { sm: 16, md: 20, lg: 24 };
const BUTTON_SIZE: Record<ButtonSize, number> = { sm: 36, md: 44, lg: 52 };

export function IconButton({
  icon,
  size = 'md',
  variant = 'ghost',
  iconColor,
  accessibilityLabel,
  ...rest
}: IconButtonProps) {
  const { colors, radius } = useTheme();

  const bgColor =
    variant === 'filled' ? colors.primary.default
    : variant === 'outline' ? 'transparent'
    : 'transparent';

  const resolvedIconColor = iconColor ?? (variant === 'filled' ? colors.primary.contrast : colors.text.primary);
  const dim = BUTTON_SIZE[size];

  return (
    <BaseButton
      size={size}
      backgroundColor={bgColor}
      borderColor={variant === 'outline' ? colors.border.default : undefined}
      borderWidth={variant === 'outline' ? 1.5 : 0}
      style={{ width: dim, height: dim, borderRadius: radius.full, paddingHorizontal: 0, minWidth: dim }}
      accessibilityLabel={accessibilityLabel ?? String(icon)}
      {...rest}
    >
      <Ionicons name={icon} size={ICON_SIZE[size]} color={resolvedIconColor} />
    </BaseButton>
  );
}
