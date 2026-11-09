import React from 'react';
import { Redirect } from 'expo-router';
import { useAuthStore } from '../src/store/auth.store';
import { AppRoutes, ROLE_DEFAULT_ROUTES } from '../src/constants/routes';
import { AppSplashLoader } from '../src/components/common/AppSplashLoader';

export default function RootIndex() {
  const { status, user, initData } = useAuthStore();

  if (status === 'loading') {
    return <AppSplashLoader />;
  }

  if (status === 'authenticated' && user) {
    const targetRoute = initData?.navigation?.defaultRoute ?? ROLE_DEFAULT_ROUTES[user.role];
    return <Redirect href={(targetRoute || AppRoutes.CUSTOMER.HOME) as any} />;
  }

  return <Redirect href={AppRoutes.AUTH.LOGIN as any} />;
}


