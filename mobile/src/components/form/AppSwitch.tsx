import React, { useRef } from 'react';
import { View, Text, Pressable, Animated, StyleSheet } from 'react-native';
import { useTheme, colors as themeColors } from '../../theme/index';

export interface AppSwitchProps {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label?: string;
  disabled?: boolean;
  accessibilityLabel?: string;
}

const TRACK_W = 50;
const TRACK_H = 28;
const THUMB = 22;
const OFFSET = (TRACK_H - THUMB) / 2;

export function AppSwitch({ value, onValueChange, label, disabled = false, accessibilityLabel }: AppSwitchProps) {
  const { colors, radius, typography, animation } = useTheme();
  const translateX = useRef(new Animated.Value(value ? TRACK_W - THUMB - OFFSET : OFFSET)).current;

  const toggle = () => {
    if (disabled) return;
    const toValue = value ? OFFSET : TRACK_W - THUMB - OFFSET;
    Animated.timing(translateX, {
      toValue,
      duration: animation.duration.normal,
      easing: animation.easing.ease,
      useNativeDriver: true,
    }).start();
    onValueChange(!value);
  };

  return (
    <Pressable
      onPress={toggle}
      style={styles.row}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked: value, disabled }}
    >
      {label ? (
        <Text
          style={{
            flex: 1,
            color: colors.text.primary,
            fontSize: typography.fontSize.base,
            fontFamily: typography.fontFamily.regular,
            opacity: disabled ? 0.5 : 1,
          }}
        >
          {label}
        </Text>
      ) : null}

      <View
        style={{
          width: TRACK_W,
          height: TRACK_H,
          borderRadius: radius.full,
          backgroundColor: value ? colors.primary.default : colors.border.default,
          opacity: disabled ? 0.5 : 1,
          justifyContent: 'center',
        }}
      >
        <Animated.View
          style={{
            width: THUMB,
            height: THUMB,
            borderRadius: radius.full,
            backgroundColor: themeColors.white,
            transform: [{ translateX }],
          }}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12 } });
