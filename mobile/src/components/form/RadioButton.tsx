import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/index';

export interface RadioButtonProps {
  selected: boolean;
  onSelect: () => void;
  label?: string;
  value: string;
  disabled?: boolean;
}

export function RadioButton({ selected, onSelect, label, disabled = false, value }: RadioButtonProps) {
  const { colors, spacing, radius, typography } = useTheme();

  return (
    <Pressable
      onPress={() => !disabled && onSelect()}
      style={styles.row}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityLabel={label ?? value}
      accessibilityState={{ selected, disabled }}
    >
      <View
        style={[
          styles.outer,
          {
            width: 22,
            height: 22,
            borderRadius: radius.full,
            borderWidth: 2,
            borderColor: selected ? colors.primary.default : colors.border.default,
            opacity: disabled ? 0.5 : 1,
          },
        ]}
      >
        {selected ? (
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: radius.full,
              backgroundColor: colors.primary.default,
            }}
          />
        ) : null}
      </View>

      {label ? (
        <Text
          style={{
            marginLeft: spacing[2],
            color: colors.text.primary,
            fontSize: typography.fontSize.base,
            fontFamily: typography.fontFamily.regular,
          }}
        >
          {label}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', minHeight: 44 }, outer: { alignItems: 'center', justifyContent: 'center' } });
