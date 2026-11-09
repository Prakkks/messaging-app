import React from 'react';
import { View, Text } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/index';
import { PrimaryButton } from '../buttons/PrimaryButton';

type IoniconsName = keyof typeof Ionicons.glyphMap;

export interface EmptyStateProps {
  icon?: IoniconsName;
  title: string;
  description?: string;
  action?: { label: string; onPress: () => void };
}

export function EmptyState({ icon = 'file-tray-outline', title, description, action }: EmptyStateProps) {
  const { colors, typography, spacing } = useTheme();

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing[8] }}>
      <Ionicons name={icon} size={64} color={colors.text.muted} />
      <Text style={{ color: colors.text.primary, fontSize: typography.fontSize.lg, fontFamily: typography.fontFamily.semiBold, marginTop: spacing[4], textAlign: 'center' }}>
        {title}
      </Text>
      {description ? (
        <Text style={{ color: colors.text.muted, fontSize: typography.fontSize.base, fontFamily: typography.fontFamily.regular, marginTop: spacing[2], textAlign: 'center', lineHeight: typography.fontSize.base * typography.lineHeight.relaxed }}>
          {description}
        </Text>
      ) : null}
      {action ? (
        <View style={{ marginTop: spacing[6] }}>
          <PrimaryButton title={action.label} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}
