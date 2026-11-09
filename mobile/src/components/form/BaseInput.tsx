/**
 * BaseInput — private shared foundation for all text input variants.
 * Handles: label, error message, hint text, focus border, disabled state.
 */
import React, { useState, forwardRef } from 'react';
import {
  View,
  Text,
  TextInput as RNTextInput,
  StyleSheet,
  Platform,
  type TextInputProps as RNTextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../../theme/index';

export interface BaseInputProps extends RNTextInputProps {
  label?: string;
  error?: string;
  hint?: string;
  disabled?: boolean;
  required?: boolean;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<ViewStyle>;
  /** Slot for prefix icon/element inside input */
  leftElement?: React.ReactNode;
  /** Slot for suffix icon/element inside input */
  rightElement?: React.ReactNode;
}

export const BaseInput = forwardRef<React.ElementRef<typeof RNTextInput>, BaseInputProps>(
  (
    {
      label,
      error,
      hint,
      disabled = false,
      required = false,
      containerStyle,
      inputStyle,
      leftElement,
      rightElement,
      onFocus,
      onBlur,
      style,
      ...rest
    },
    ref,
  ) => {
    const { colors, typography, spacing, radius } = useTheme();
    const [focused, setFocused] = useState(false);

    const borderColor = error
      ? colors.status.error
      : focused
        ? colors.border.focus
        : colors.border.default;

    return (
      <View style={[styles.container, containerStyle]}>
        {/* Label */}
        {label ? (
          <Text
            style={[
              styles.label,
              {
                color: error ? colors.status.error : colors.text.secondary,
                fontSize: typography.fontSize.sm,
                fontFamily: typography.fontFamily.medium,
                marginBottom: spacing[1],
              },
            ]}
          >
            {label}
            {required ? (
              <Text style={{ color: colors.status.error }}> *</Text>
            ) : null}
          </Text>
        ) : null}

        {/* Input row */}
        <View
          style={[
            styles.inputRow,
            {
              backgroundColor: colors.input.background,
              borderColor,
              borderRadius: radius.md,
              minHeight: 48,
              opacity: disabled ? 0.5 : 1,
              paddingHorizontal: spacing[3],
            },
            inputStyle,
          ]}
        >
          {leftElement ? <View style={styles.side}>{leftElement}</View> : null}

          <RNTextInput
            ref={ref}
            style={[
              styles.input,
              {
                color: colors.text.primary,
                fontSize: typography.fontSize.base,
                fontFamily: typography.fontFamily.regular,
                flex: 1,
              },
              style,
            ]}
            placeholderTextColor={colors.input.placeholder}
            editable={!disabled}
            onFocus={(e) => {
              setFocused(true);
              onFocus?.(e);
            }}
            onBlur={(e) => {
              setFocused(false);
              onBlur?.(e);
            }}
            accessibilityState={{ disabled }}
            {...rest}
          />

          {rightElement ? <View style={styles.side}>{rightElement}</View> : null}
        </View>

        {/* Error / hint */}
        {error ? (
          <Text
            style={[
              styles.helper,
              { color: colors.status.error, fontSize: typography.fontSize.xs, marginTop: spacing[1] },
            ]}
            accessibilityLiveRegion="polite"
          >
            {error}
          </Text>
        ) : hint ? (
          <Text
            style={[
              styles.helper,
              { color: colors.text.muted, fontSize: typography.fontSize.xs, marginTop: spacing[1] },
            ]}
          >
            {hint}
          </Text>
        ) : null}
      </View>
    );
  },
);

BaseInput.displayName = 'BaseInput';

const styles = StyleSheet.create({
  container: { width: '100%' },
  label: {},
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    minHeight: 48,
  },
  input: {
    paddingVertical: Platform.OS === 'android' ? 8 : 10,
    minHeight: 46,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  side: { marginHorizontal: 4 },
  helper: {},
});
