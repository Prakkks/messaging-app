import React from 'react';
import {
  SafeAreaView,
  KeyboardAvoidingView,
  ScrollView,
  View,
  Platform,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '../../theme/index';
import { NetworkStatusBar } from './NetworkStatusBar';

export interface ScreenContainerProps {
  children: React.ReactNode;
  scrollable?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
}

export function ScreenContainer({
  children,
  scrollable = true,
  padded = true,
  style,
  contentStyle,
}: ScreenContainerProps) {
  const { colors, spacing } = useTheme();

  const padding = padded ? { paddingHorizontal: spacing[4], paddingTop: spacing[4] } : {};

  return (
    <SafeAreaView style={[{ flex: 1, backgroundColor: colors.background.primary }, style]}>
      <NetworkStatusBar />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        {scrollable ? (
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={[{ flexGrow: 1, ...padding }, contentStyle]}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1, ...padding }, contentStyle]}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
