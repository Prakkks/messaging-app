import React, { forwardRef } from 'react';
import { Text, TextInput as RNTextInput, StyleSheet } from 'react-native';
import { useTheme } from '../../theme/index';
import { BaseInput, type BaseInputProps } from './BaseInput';

export interface TextAreaProps extends BaseInputProps {
  numberOfLines?: number;
  maxLength?: number;
  showCharCount?: boolean;
}

export const TextArea = forwardRef<React.ElementRef<typeof RNTextInput>, TextAreaProps>(
  ({ numberOfLines = 4, maxLength, showCharCount = false, value, ...props }, ref) => {
    const { colors, typography, spacing } = useTheme();

    return (
      <>
        <BaseInput
          ref={ref}
          value={value}
          multiline
          numberOfLines={numberOfLines}
          maxLength={maxLength}
          style={styles.input}
          inputStyle={{ alignItems: 'flex-start', minHeight: numberOfLines * 24 + 20 }}
          {...props}
        />
        {showCharCount && maxLength ? (
          <Text
            style={{
              alignSelf: 'flex-end',
              color: colors.text.muted,
              fontSize: typography.fontSize.xs,
              marginTop: spacing[1],
            }}
          >
            {(value ?? '').length}/{maxLength}
          </Text>
        ) : null}
      </>
    );
  },
);

TextArea.displayName = 'TextArea';

const styles = StyleSheet.create({
  input: {
    paddingTop: 10,
    textAlignVertical: 'top',
    includeFontPadding: false,
  },
});
