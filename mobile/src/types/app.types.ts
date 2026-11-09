import type { UserProfile, UserRole } from './user.types';

export interface AppNavTab {
  name: string;
  label: string;
  icon: string;
  route: string;
}

export interface AppNavigationContext {
  defaultRoute: string;
  tabs: AppNavTab[];
}

export interface AppBadgesContext {
  inbox: number;
  directory: number;
  broadcast: number;
}

export interface CustomerRoleContext {
  conversationId: string | null;
  assignedAdmin: {
    id: string;
    displayName: string;
    username: string;
    avatarKey?: string;
  } | null;
  supportStatus: string;
  unreadMessages: number;
}

export interface AdminRoleContext {
  assignedConversationsCount: number;
  unassignedQueueCount: number;
  unreadSupportMessages: number;
}

export interface SuperAdminRoleContext {
  totalCustomers: number;
  totalAdmins: number;
  openConversations: number;
  privileges: string[];
}

export type RoleContext =
  | CustomerRoleContext
  | AdminRoleContext
  | SuperAdminRoleContext
  | Record<string, unknown>;

export interface AnnouncementItem {
  id: string;
  title: string;
  date: string;
  content: string;
  tag?: string;
}

export interface OfferItem {
  id: string;
  title: string;
  benefit: string;
  badge?: string;
}

export interface AppConfigContext {
  companyName: string;
  supportDisplayName: string;
  description?: string;
  supportHours?: string;
  hotline?: string;
  email?: string;
  website?: string;
  facebook?: string;
  instagram?: string;
  tiktok?: string;
  telegram?: string;
  whatsapp?: string;
  address?: string;
  announcements?: AnnouncementItem[];
  offers?: OfferItem[];
  features: {
    broadcastsEnabled: boolean;
    customerRegistrationSelfServe: boolean;
    offlineModeSupported: boolean;
  };
  businessHours?: unknown;
}

export interface AppInitResponse {
  user: UserProfile;
  navigation: AppNavigationContext;
  badges: AppBadgesContext;
  roleContext: RoleContext;
  appConfig: AppConfigContext;
}

