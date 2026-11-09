// components/FilterPill.tsx
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../../theme/index';

type FilterPillProps = {
  label: string;
  count: number;
  active: boolean;
  onPress: () => void;
};

export function FilterPill({ label, count, active, onPress }: FilterPillProps) {
  const { colors, radius, typography, mode } = useTheme();

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.filterPill,
        {
          backgroundColor: active ? colors.primary.default : colors.background.card,
          borderColor: active ? colors.primary.default : colors.border.default,
          borderRadius: radius.full,
        },
      ]}
    >
      <Text
        style={[
          styles.filterText,
          {
            color: active ? colors.text.inverse : colors.text.muted,
            fontFamily: active ? typography.fontFamily.bold : typography.fontFamily.medium,
          },
        ]}
      >
        {label}
      </Text>

      {/* <View
        style={[
          styles.countBadge,
          {
            backgroundColor: active
              ? 'rgba(255, 255, 255, 0.28)'
              : colors.background.muted,
          },
        ]}
      >
        <Text
          style={[
            styles.countBadgeText,
            {
              color: active ? colors.text.inverse : colors.text.secondary,
              fontFamily: typography.fontFamily.semiBold,
            },
          ]}
        >
          {count}
        </Text>
      </View> */}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filterPill: {
    height: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
  },
  filterText: { fontSize: 12 },
  countBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8,
    minWidth: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countBadgeText: { fontSize: 10 },
});