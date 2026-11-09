import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';

export interface CheckboxProps {
  checked: boolean;
  onToggle: (checked: boolean) => void;
  label?: string;
  disabled?: boolean;
  error?: string;
  accessibilityLabel?: string;
}

export function Checkbox({ checked, onToggle, label, disabled = false, error, accessibilityLabel }: CheckboxProps) {
  const { colors, spacing, radius, typography } = useTheme();

  return (
    <Pressable
      onPress={() => !disabled && onToggle(!checked)}
      style={styles.row}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ checked, disabled }}
    >
      <View
        style={[
          styles.box,
          {
            width: 22,
            height: 22,
            borderRadius: radius.sm,
            borderWidth: 2,
            borderColor: error
              ? colors.status.error
              : checked
                ? colors.primary.default
                : colors.border.default,
            backgroundColor: checked ? colors.primary.default : colors.input.background,
            opacity: disabled ? 0.5 : 1,
          },
        ]}
      >
        {checked ? <Ionicons name="checkmark" size={14} color={colors.primary.contrast} /> : null}
      </View>

      {label ? (
        <Text
          style={{
            marginLeft: spacing[2],
            color: colors.text.primary,
            fontSize: typography.fontSize.base,
            fontFamily: typography.fontFamily.regular,
            flex: 1,
          }}
        >
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', minHeight: 44 }, box: { alignItems: 'center', justifyContent: 'center' } });
