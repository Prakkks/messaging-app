import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { NativeSwipeTabs, type SwipeTabItem } from '../navigation/NativeSwipeTabs';
import { SuperAdminOverviewView } from './SuperAdminOverviewView';
import { UnifiedDirectoryView } from '../directory/UnifiedDirectoryView';
import { SuperAdminBroadcastView } from './SuperAdminBroadcastView';
import { UnifiedProfileView } from '../profile/UnifiedProfileView';
import { AppRoutes, TabKeys } from '../../constants/routes';
import { useAuthStore } from '../../store/auth.store';

const SUPER_ADMIN_TABS = [...TabKeys.SUPER_ADMIN];

interface SuperAdminPortalContainerProps {
  initialTab?: string;
}

export function SuperAdminPortalContainer({ initialTab = 'overview' }: SuperAdminPortalContainerProps) {
  const initBadges = useAuthStore((s) => s.initData?.badges);
  const overviewBadge = initBadges?.inbox ?? 0;

  const tabs: SwipeTabItem[] = [
    {
      key: 'overview',
      label: 'Inbox',
      icon: ({ focused, color, size }) => (
        <Ionicons
          name={focused ? 'chatbox-ellipses' : 'chatbox-ellipses-outline'}
          size={size ?? 21}
          color={color}
        />
      ),
      badge: overviewBadge > 0 ? overviewBadge : undefined,
      component: <SuperAdminOverviewView />,
    },
    {
      key: 'directory',
      label: 'Directory',
      icon: ({ focused, color, size }) => (
        <Ionicons
          name={focused ? 'people' : 'people-outline'}
          size={size ?? 21}
          color={color}
        />
      ),
      component: (
        <UnifiedDirectoryView
          tabs={SUPER_ADMIN_TABS}
          activeTab="directory"
          basePath={AppRoutes.SUPER_ADMIN.ROOT}
        />
      ),
    },
    {
      key: 'broadcast',
      label: 'Broadcast',
      icon: ({ focused, color, size }) => (
        <Ionicons
          name={focused ? 'megaphone' : 'megaphone-outline'}
          size={size ?? 21}
          color={color}
        />
      ),
      component: <SuperAdminBroadcastView />,
    },
    {
      key: 'profile',
      label: 'Profile',
      icon: ({ focused, color, size }) => (
        <Ionicons
          name={focused ? 'person' : 'person-outline'}
          size={size ?? 21}
          color={color}
        />
      ),
      component: (
        <UnifiedProfileView
          tabs={SUPER_ADMIN_TABS}
          activeTab="profile"
          basePath={AppRoutes.SUPER_ADMIN.ROOT}
        />
      ),
    },
  ];

  return (
    <NativeSwipeTabs
      tabs={tabs}
      initialTab={initialTab}
      badges={{
        overview: overviewBadge > 0 ? overviewBadge : undefined,
      }}
    />
  );
}

