import React, { forwardRef, useState } from 'react';
import { TextInput as RNTextInput, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';
import { BaseInput, type BaseInputProps } from './BaseInput';

export type PasswordInputProps = Omit<BaseInputProps, 'secureTextEntry' | 'rightElement'>;

export const PasswordInput = forwardRef<React.ElementRef<typeof RNTextInput>, PasswordInputProps>(
  (props, ref) => {
    const { colors } = useTheme();
    const [visible, setVisible] = useState(false);

    return (
      <BaseInput
        ref={ref}
        autoCapitalize="none"
        autoCorrect={false}
        secureTextEntry={!visible}
        rightElement={
          <Pressable
            onPress={() => setVisible((v) => !v)}
            accessibilityLabel={visible ? 'Hide password' : 'Show password'}
            accessibilityRole="button"
            hitSlop={8}
          >
            <Ionicons
              name={visible ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={colors.text.muted}
            />
          </Pressable>
        }
        {...props}
      />
    );
  },
);

PasswordInput.displayName = 'PasswordInput';
