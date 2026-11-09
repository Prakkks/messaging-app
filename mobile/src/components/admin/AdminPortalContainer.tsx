import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { NativeSwipeTabs, type SwipeTabItem } from '../navigation/NativeSwipeTabs';
import { AdminInboxView } from './AdminInboxView';
import { UnifiedDirectoryView } from '../directory/UnifiedDirectoryView';
import { AdminBroadcastView } from './AdminBroadcastView';
import { UnifiedProfileView } from '../profile/UnifiedProfileView';
import { AppRoutes, TabKeys } from '../../constants/routes';
import { useAuthStore } from '../../store/auth.store';

const ADMIN_TABS = [...TabKeys.ADMIN];

interface AdminPortalContainerProps {
  initialTab?: string;
}

export function AdminPortalContainer({ initialTab = 'inbox' }: AdminPortalContainerProps) {
  const initBadges = useAuthStore((s) => s.initData?.badges);
  const inboxBadge = initBadges?.inbox ?? 3;

  const tabs: SwipeTabItem[] = [
    {
      key: 'inbox',
      label: 'Inbox',
      icon: ({ focused, color, size }) => (
        <Ionicons
          name={focused ? 'chatbox-ellipses' : 'chatbox-ellipses-outline'}
          size={size ?? 21}
          color={color}
        />
      ),
      badge: inboxBadge > 0 ? inboxBadge : undefined,
      component: <AdminInboxView />,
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
          tabs={ADMIN_TABS}
          activeTab="directory"
          basePath={AppRoutes.ADMIN.ROOT}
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
      component: <AdminBroadcastView />,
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
          tabs={ADMIN_TABS}
          activeTab="profile"
          basePath={AppRoutes.ADMIN.ROOT}
        />
      ),
    },
  ];

  return (
    <NativeSwipeTabs
      tabs={tabs}
      initialTab={initialTab}
      badges={{
        inbox: inboxBadge > 0 ? inboxBadge : undefined,
      }}
    />
  );
}

