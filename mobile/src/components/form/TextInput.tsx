import React, { forwardRef } from 'react';
import { TextInput as RNTextInput } from 'react-native';
import { BaseInput, type BaseInputProps } from './BaseInput';

export type TextInputProps = BaseInputProps;

export const TextInput = forwardRef<React.ElementRef<typeof RNTextInput>, TextInputProps>(
  (props, ref) => <BaseInput ref={ref} autoCapitalize="none" autoCorrect={false} {...props} />,
);

TextInput.displayName = 'TextInput';
