import { StatusBar } from 'expo-status-bar';
import { Platform, View, Text, StyleSheet } from 'react-native';
import { useTheme } from '../src/theme/index';

export default function ModalScreen() {
  const { colors, typography, spacing } = useTheme();

  return (
    <View style={[styles.container, { backgroundColor: colors.background.primary }]}>
      <Text
        style={{
          color: colors.text.primary,
          fontSize: typography.fontSize.xl,
          fontFamily: typography.fontFamily.bold,
        }}
      >
        Modal
      </Text>

      <View
        style={[
          styles.separator,
          { backgroundColor: colors.border.default, marginVertical: spacing[6] },
        ]}
      />

      <Text
        style={{
          color: colors.text.muted,
          fontSize: typography.fontSize.sm,
          fontFamily: typography.fontFamily.regular,
        }}
      >
        This modal is ready for future content.
      </Text>

      <StatusBar style={Platform.OS === 'ios' ? 'light' : 'auto'} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  separator: { height: 1, width: '80%' },
});
