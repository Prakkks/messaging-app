import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  FlatList,
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';

export interface DropdownOption<T = string> {
  label: string;
  value: T;
}

export interface DropdownProps<T = string> {
  options: DropdownOption<T>[];
  value?: T;
  onSelect: (option: DropdownOption<T>) => void;
  placeholder?: string;
  label?: string;
  error?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Dropdown<T = string>({
  options,
  value,
  onSelect,
  placeholder = 'Select…',
  label,
  error,
  disabled = false,
  style,
}: DropdownProps<T>) {
  const { colors, typography, spacing, radius, shadows } = useTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);

  const borderColor = error ? colors.status.error : colors.border.default;

  return (
    <View style={[styles.container, style]}>
      {label ? (
        <Text style={{ color: colors.text.secondary, fontSize: typography.fontSize.sm, fontFamily: typography.fontFamily.medium, marginBottom: spacing[1] }}>
          {label}
        </Text>
      ) : null}

      <Pressable
        onPress={() => !disabled && setOpen(true)}
        style={[
          styles.trigger,
          {
            height: 48,
            minHeight: 48,
            paddingHorizontal: spacing[3],
            borderRadius: radius.md,
            borderColor,
            backgroundColor: colors.input.background,
            opacity: disabled ? 0.5 : 1,
          },
        ]}
        accessibilityRole="combobox"
        accessibilityLabel={label ?? placeholder}
        accessibilityState={{ disabled, expanded: open }}
      >
        <Text style={{ flex: 1, color: selected ? colors.text.primary : colors.input.placeholder, fontSize: typography.fontSize.base, fontFamily: typography.fontFamily.regular }}>
          {selected?.label ?? placeholder}
        </Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.text.muted} />
      </Pressable>

      {error ? <Text style={{ color: colors.status.error, fontSize: typography.fontSize.xs, marginTop: spacing[1] }}>{error}</Text> : null}

      <Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={[styles.sheet, { backgroundColor: colors.background.card, borderRadius: radius.lg, ...shadows.lg }]}>
            <FlatList
              data={options}
              keyExtractor={(item) => String(item.value)}
              keyboardShouldPersistTaps="always"
              renderItem={({ item }) => {
                const isSelected = item.value === value;
                return (
                  <Pressable
                    onPress={() => { onSelect(item); setOpen(false); }}
                    style={[styles.option, { paddingHorizontal: spacing[4], paddingVertical: spacing[3], backgroundColor: isSelected ? colors.primary.subtle : 'transparent' }]}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected: isSelected }}
                  >
                    <Text style={{ color: isSelected ? colors.primary.default : colors.text.primary, fontSize: typography.fontSize.base, fontFamily: isSelected ? typography.fontFamily.semiBold : typography.fontFamily.regular }}>
                      {item.label}
                    </Text>
                    {isSelected ? <Ionicons name="checkmark" size={18} color={colors.primary.default} /> : null}
                  </Pressable>
                );
              }}
            />
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%' },
  trigger: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  sheet: { maxHeight: 320, overflow: 'hidden' },
  option: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
