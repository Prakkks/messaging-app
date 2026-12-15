import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { NativeSwipeTabs, type SwipeTabItem } from '../navigation/NativeSwipeTabs';
import { UnifiedProfileView } from '../profile/UnifiedProfileView';
import { CustomerHomeView } from './CustomerHomeView';
import { CustomerUpdatesView } from './CustomerUpdatesView';
import { CustomerLoungeAudioProvider } from './CustomerLoungeAudioContext';
import { AppRoutes, TabKeys } from '../../constants/routes';
import { useAuthStore } from '../../store/auth.store';

interface CustomerPortalContainerProps {
  initialTab?: string;
}

export function CustomerPortalContainer({ initialTab = 'home' }: CustomerPortalContainerProps) {
  const initBadges = useAuthStore((s) => s.initData?.badges);
  const homeBadge = initBadges?.inbox && initBadges.inbox > 0 ? initBadges.inbox : undefined;

  const tabs: SwipeTabItem[] = [
    {
      key: 'home',
      label: 'Home',
      icon: ({ focused, color, size }) => (
        <Ionicons name={focused ? 'home' : 'home-outline'} size={size ?? 21} color={color} />
      ),
      badge: homeBadge && homeBadge > 0 ? homeBadge : undefined,
      component: <CustomerHomeView />,
    },
    {
      key: 'updates',
      label: 'Information',
      icon: ({ focused, color, size }) => (
        <Ionicons name={focused ? 'information-circle' : 'information-circle-outline'} size={size ?? 21} color={color} />
      ),
      component: <CustomerUpdatesView />,
    },
    {
      key: 'profile',
      label: 'Profile',
      icon: ({ focused, color, size }) => (
        <Ionicons name={focused ? 'person' : 'person-outline'} size={size ?? 21} color={color} />
      ),
      component: (
        <UnifiedProfileView
          tabs={[...TabKeys.CUSTOMER]}
          activeTab="profile"
          basePath={AppRoutes.CUSTOMER.ROOT}
        />
      ),
    },
  ];

  return (
    <CustomerLoungeAudioProvider>
      <NativeSwipeTabs
        tabs={tabs}
        initialTab={initialTab}
        badges={{
          home: homeBadge && homeBadge > 0 ? homeBadge : undefined,
        }}
      />
    </CustomerLoungeAudioProvider>
  );
}

