import React, { forwardRef } from 'react';
import { TextInput as RNTextInput, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';
import { BaseInput, type BaseInputProps } from './BaseInput';

export interface SearchInputProps extends Omit<BaseInputProps, 'leftElement' | 'rightElement'> {
  onClear?: () => void;
}

export const SearchInput = forwardRef<React.ElementRef<typeof RNTextInput>, SearchInputProps>(
  ({ onClear, value, ...props }, ref) => {
    const { colors } = useTheme();

    return (
      <BaseInput
        ref={ref}
        value={value}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        leftElement={
          <Ionicons name="search-outline" size={18} color={colors.text.muted} />
        }
        rightElement={
          value && onClear ? (
            <Pressable
              onPress={onClear}
              accessibilityLabel="Clear search"
              accessibilityRole="button"
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={18} color={colors.text.muted} />
            </Pressable>
          ) : undefined
        }
        {...props}
      />
    );
  },
);

SearchInput.displayName = 'SearchInput';
