import { Redirect, Slot } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { useAuthStore } from '../../src/store/auth.store';
import { useTheme } from '../../src/theme/index';
import { AppRoutes, ROLE_DEFAULT_ROUTES } from '../../src/constants/routes';

/**
 * (app) group layout — central auth guard + role-based landing redirection.
 */
export default function AppLayout() {
  const { status, user, initData } = useAuthStore();
  const { colors }                 = useTheme();

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background.primary }}>
        <ActivityIndicator size="large" color={colors.primary.default} />
      </View>
    );
  }

  if (status === 'unauthenticated' || !user) {
    return <Redirect href={AppRoutes.AUTH.LOGIN as any} />;
  }

  // Redirect authenticated user to their role-specific landing route
  const targetRoute = initData?.navigation?.defaultRoute ?? ROLE_DEFAULT_ROUTES[user.role];

  if (targetRoute) {
    return <Redirect href={targetRoute as any} />;
  }

  return <Slot />;
}

