import { Stack } from 'expo-router';
import { colors } from '../../src/theme/tokens/colors';

/**
 * (auth) group layout — public screens (login, forgot password in future).
 * No auth required to access routes in this group.
 */
export default function AuthLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'none',
        contentStyle: { backgroundColor: colors.brand.darkBg },
      }}
    >
      <Stack.Screen name="login" />
    </Stack>
  );
}
