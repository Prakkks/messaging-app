/**
 * BaseButton — private shared foundation for all button variants.
 * Not exported. Use PrimaryButton, SecondaryButton, etc. instead.
 */
import React, { useRef } from 'react';
import {
  Animated,
  Pressable,
  ActivityIndicator,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
  type TextStyle,
} from 'react-native';
import { useTheme } from '../../theme/index';

export type ButtonSize = 'sm' | 'md' | 'lg';

export interface BaseButtonProps {
  onPress?: () => void;
  onLongPress?: () => void;
  disabled?: boolean;
  loading?: boolean;
  size?: ButtonSize;
  style?: StyleProp<ViewStyle>;
  labelStyle?: StyleProp<TextStyle>;
  accessibilityLabel?: string;
  children: React.ReactNode;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
}

const SIZE_MAP: Record<ButtonSize, { height: number; paddingH: number; minWidth: number; fontSize: number }> = {
  sm: { height: 38,  paddingH: 18, minWidth: 80,  fontSize: 13 },
  md: { height: 48,  paddingH: 24, minWidth: 120, fontSize: 15 },
  lg: { height: 56,  paddingH: 32, minWidth: 160, fontSize: 16 },
};

export function BaseButton({
  onPress,
  onLongPress,
  disabled = false,
  loading = false,
  size = 'md',
  style,
  accessibilityLabel,
  children,
  backgroundColor = 'transparent',
  borderColor,
  borderWidth = 0,
}: BaseButtonProps) {
  const { radius, animation, shadows } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const { height, paddingH, minWidth } = SIZE_MAP[size];
  const isDisabled = disabled || loading;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.94,
      useNativeDriver: true,
      speed: 50,
      bounciness: 0,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 40,
      bounciness: 4,
    }).start();
  };

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={isDisabled}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
    >
      <Animated.View
        style={[
          styles.base,
          {
            height,
            paddingHorizontal: paddingH,
            minWidth,
            // Pill shape by default — modern messaging app look
            borderRadius: radius.full,
            backgroundColor,
            borderColor: borderColor ?? 'transparent',
            borderWidth,
            opacity: isDisabled ? 0.45 : 1,
            transform: [{ scale: scaleAnim }],
          },
          style,
        ]}
      >
        {loading ? (
          <ActivityIndicator size="small" color="currentColor" />
        ) : (
          children
        )}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
