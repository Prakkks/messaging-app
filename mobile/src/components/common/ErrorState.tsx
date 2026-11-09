import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';
import { OutlineButton } from '../buttons/OutlineButton';

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Something went wrong',
  description = 'An unexpected error occurred. Please try again.',
  onRetry,
}: ErrorStateProps) {
  const { colors, typography, spacing } = useTheme();

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing[8] }}>
      <Ionicons name="alert-circle-outline" size={64} color={colors.status.error} />
      <Text style={{ color: colors.text.primary, fontSize: typography.fontSize.lg, fontFamily: typography.fontFamily.semiBold, marginTop: spacing[4], textAlign: 'center' }}>
        {title}
      </Text>
      <Text style={{ color: colors.text.muted, fontSize: typography.fontSize.base, fontFamily: typography.fontFamily.regular, marginTop: spacing[2], textAlign: 'center' }}>
        {description}
      </Text>
      {onRetry ? (
        <View style={{ marginTop: spacing[6] }}>
          <OutlineButton title="Try again" onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}
