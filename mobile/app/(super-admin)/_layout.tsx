import React from 'react';
import { Redirect, Slot } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';
import { useAuthStore } from '../../src/store/auth.store';
import { useTheme } from '../../src/theme/index';
import { AppRoutes, ROLE_DEFAULT_ROUTES } from '../../src/constants/routes';

/**
 * Super Admin Layout Route Guard — strictly enforces SUPER_ADMIN role access.
 * Unauthenticated users are redirected to login.
 * Authenticated users with different roles are redirected to their authorized landing route.
 */
export default function SuperAdminLayout() {
  const { status, user } = useAuthStore();
  const { colors }       = useTheme();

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

  if (user.role !== 'SUPER_ADMIN') {
    return <Redirect href={ROLE_DEFAULT_ROUTES[user.role] as any} />;
  }

  return <Slot />;
}
