import mongoose from 'mongoose';
import { User } from '../../models/User.model.js';
import { Conversation } from '../../models/Conversation.model.js';
import { CompanySettings } from '../../models/CompanySettings.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { Role, ConversationType, ConversationStatus } from '../../models/types/enums.js';

export interface AppNavTab {
  name: string;
  label: string;
  icon: string;
  route: string;
}

export interface AppInitResult {
  user: {
    id: string;
    userId: string;
    role: Role;
    username: string;
    displayName: string;
    customerId?: string;
    email?: string;
    avatarKey?: string;
    accountStatus: string;
    businessStatus?: string;
    customerPoints?: number;
    adminNotes?: string;
  };
  navigation: {
    defaultRoute: string;
    tabs: AppNavTab[];
  };
  badges: {
    inbox: number;
    directory: number;
    broadcast: number;
  };
  roleContext: Record<string, unknown>;
  appConfig: {
    companyName: string;
    supportDisplayName: string;
    features: {
      broadcastsEnabled: boolean;
      customerRegistrationSelfServe: boolean;
      offlineModeSupported: boolean;
    };
    businessHours?: unknown;
  };
}

// In-memory hot cache for CompanySettings (avoids hitting MongoDB on every app bootstrap & push notification)
const COMPANY_CACHE_TTL_MS = 60_000;
let cachedCompanySettings: { data: any; expiresAt: number } | null = null;

export function invalidateCompanySettingsCache(): void {
  cachedCompanySettings = null;
}

export async function getAppInit(userId: string, userRole: Role): Promise<AppInitResult> {
  const userObjId = new mongoose.Types.ObjectId(userId);

  // Execute User lookup, Role Context queries, and CompanySettings lookup concurrently
  const [user, company, customerConv, adminCounts, superAdminCounts] = await Promise.all([
    User.findById(userObjId).lean(),
    getCompanySettings(),
    userRole === Role.CUSTOMER
      ? Conversation.findOne({
          customerId: userObjId,
          type: ConversationType.CUSTOMER_SUPPORT,
        })
          .populate('assignedAdminId', 'displayName username avatarKey')
          .lean()
      : Promise.resolve(null),
    userRole === Role.ADMIN
      ? Promise.all([
          Conversation.countDocuments({
            assignedAdminId: userObjId,
            status: ConversationStatus.OPEN,
          }),
          Conversation.countDocuments({
            type: ConversationType.CUSTOMER_SUPPORT,
            assignedAdminId: { $exists: false },
            status: ConversationStatus.OPEN,
          }),
        ])
      : Promise.resolve(null),
    userRole === Role.SUPER_ADMIN
      ? Promise.all([
          User.countDocuments({ role: Role.CUSTOMER }),
          User.countDocuments({ role: { $in: [Role.ADMIN, Role.SUPER_ADMIN] } }),
          Conversation.countDocuments({ status: ConversationStatus.OPEN }),
        ])
      : Promise.resolve(null),
  ]);

  if (!user) {
    throw ApiError.notFound('User not found');
  }

  // 1. Resolve Navigation Tabs & Default Route based on Role
  let defaultRoute = '/(customer)/home';
  let tabs: AppNavTab[] = [];

  if (userRole === Role.CUSTOMER) {
    defaultRoute = '/(customer)/home';
    tabs = [
      { name: 'home', label: 'Home', icon: 'chatbubble-outline', route: '/(customer)/home' },
      { name: 'profile', label: 'Profile', icon: 'person-outline', route: '/(customer)/profile' },
    ];
  } else if (userRole === Role.ADMIN) {
    defaultRoute = '/(admin)/inbox';
    tabs = [
      { name: 'inbox', label: 'Inbox', icon: 'chatbubbles-outline', route: '/(admin)/inbox' },
      { name: 'directory', label: 'Directory', icon: 'people-outline', route: '/(admin)/directory' },
      { name: 'broadcast', label: 'Broadcast', icon: 'megaphone-outline', route: '/(admin)/broadcast' },
      { name: 'profile', label: 'Profile', icon: 'person-outline', route: '/(admin)/profile' },
    ];
  } else if (userRole === Role.SUPER_ADMIN) {
    defaultRoute = '/(super-admin)/overview';
    tabs = [
      { name: 'overview', label: 'Overview', icon: 'grid-outline', route: '/(super-admin)/overview' },
      { name: 'directory', label: 'Directory', icon: 'people-outline', route: '/(super-admin)/directory' },
      { name: 'broadcast', label: 'Broadcast', icon: 'megaphone-outline', route: '/(super-admin)/broadcast' },
      { name: 'profile', label: 'Profile', icon: 'person-outline', route: '/(super-admin)/profile' },
    ];
  }

  // 2. Resolve Role Context & Badges
  let roleContext: Record<string, unknown> = {};
  let badges = { inbox: 0, directory: 0, broadcast: 0 };

  if (userRole === Role.CUSTOMER) {
    const conversation = customerConv;
    const convId = conversation?._id?.toString() ?? null;
    let assignedAdmin = null;
    if (conversation && conversation.assignedAdminId) {
      const adminObj = conversation.assignedAdminId as unknown as {
        _id: unknown;
        displayName: string;
        username: string;
        avatarKey?: string;
      };
      assignedAdmin = {
        id: String(adminObj._id),
        displayName: adminObj.displayName,
        username: adminObj.username,
        avatarKey: adminObj.avatarKey,
      };
    }

    roleContext = {
      conversationId: convId,
      assignedAdmin,
      supportStatus: conversation?.status ?? ConversationStatus.OPEN,
      unreadMessages: 0,
    };
    badges = { inbox: 0, directory: 0, broadcast: 0 };
  } else if (userRole === Role.ADMIN && adminCounts) {
    const [assignedCount, unassignedCount] = adminCounts;

    roleContext = {
      assignedConversationsCount: assignedCount,
      unassignedQueueCount: unassignedCount,
      unreadSupportMessages: 0,
    };
    badges = {
      inbox: unassignedCount,
      directory: 0,
      broadcast: 0,
    };
  } else if (userRole === Role.SUPER_ADMIN && superAdminCounts) {
    const [totalCustomers, totalAdmins, openConversations] = superAdminCounts;

    roleContext = {
      totalCustomers,
      totalAdmins,
      openConversations,
      privileges: [
        'MANAGE_CUSTOMERS',
        'MANAGE_ADMINS',
        'RESET_PASSWORDS',
        'DELETE_ACCOUNTS',
        'BROADCAST_MANAGE',
      ],
    };
    badges = {
      inbox: openConversations,
      directory: 0,
      broadcast: 0,
    };
  }

  // 3. Resolve Company / App Configuration
  const appConfig = {
    companyName: company?.companyName ?? 'Nexus Technologies Ltd.',
    supportDisplayName: company?.supportDisplayName ?? 'Customer Support',
    description: company?.description ?? '',
    supportHours: company?.supportHours ?? '',
    hotline: company?.hotline ?? '',
    email: company?.email ?? '',
    website: company?.website ?? '',
    facebook: company?.facebook ?? '',
    instagram: company?.instagram ?? company?.insta ?? '',
    insta: company?.instagram ?? company?.insta ?? '',
    tiktok: company?.tiktok ?? '',
    telegram: company?.telegram ?? '',
    whatsapp: company?.whatsapp ?? '',
    address: company?.address ?? company?.office ?? '',
    office: company?.address ?? company?.office ?? '',
    showHotline: company?.showHotline ?? true,
    showEmail: company?.showEmail ?? true,
    showWebsite: company?.showWebsite ?? true,
    showFacebook: company?.showFacebook ?? true,
    showInstagram: company?.showInstagram ?? true,
    showTiktok: company?.showTiktok ?? true,
    showTelegram: company?.showTelegram ?? true,
    showWhatsapp: company?.showWhatsapp ?? true,
    announcements: company?.announcements ?? [],
    offers: company?.offers ?? [],
    features: {
      broadcastsEnabled: true,
      customerRegistrationSelfServe: false,
      offlineModeSupported: true,
    },
    businessHours: company?.businessHours ?? null,
  };

  // 4. Return clean payload
  const uidStr = user._id.toString();
  return {
    user: {
      id: uidStr,
      userId: uidStr,
      role: user.role,
      username: user.username,
      displayName: user.displayName,
      customerId: user.customerId,
      email: user.email,
      avatarKey: user.avatarKey,
      accountStatus: user.accountStatus,
      businessStatus: userRole === Role.CUSTOMER ? user.businessStatus : undefined,
      customerPoints: userRole === Role.CUSTOMER ? (user.customerPoints ?? 0) : undefined,
      adminNotes: userRole !== Role.CUSTOMER ? user.adminNotes : undefined,
    },
    navigation: {
      defaultRoute,
      tabs,
    },
    badges,
    roleContext,
    appConfig,
  };
}

// ── Company Settings CRUD ────────────────────────────────────────────────────

export async function getCompanySettings() {
  const now = Date.now();
  if (cachedCompanySettings && cachedCompanySettings.expiresAt > now) {
    return cachedCompanySettings.data;
  }

  let company = await CompanySettings.findOne().lean();
  if (!company) {
    const created = await CompanySettings.create({
      companyName: 'Nexus Technologies Ltd.',
      supportDisplayName: 'Customer Support',
      description: 'Next-generation enterprise communication & cloud solutions.',
      supportHours: 'Mon – Sat: 8:00 AM – 9:00 PM EST',
      hotline: '+1 (800) 555-0199',
      announcements: [
        {
          id: 'ann-1',
          title: 'Scheduled System Maintenance',
          date: 'Nov 8, 2026',
          content: 'Core cloud servers will undergo brief scheduled maintenance from 2:00 AM to 3:00 AM UTC.',
          tag: 'Maintenance',
        },
        {
          id: 'ann-2',
          title: 'New Encrypted File Sharing Feature',
          date: 'Nov 2, 2026',
          content: 'You can now share files up to 100MB directly inside your support conversation.',
          tag: 'Update',
        },
      ],
      offers: [
        {
          id: 'off-1',
          title: 'Annual Enterprise Plan Renewal',
          benefit: 'Get 2 months free + priority 24/7 dedicated routing.',
          badge: 'Save 20%',
        },
        {
          id: 'off-2',
          title: 'Security Audit Consultation',
          benefit: 'Complimentary quarterly security check for your active team seats.',
          badge: 'Free',
        },
      ],
    });
    company = created.toJSON() as any;
  }

  cachedCompanySettings = {
    data: company,
    expiresAt: now + COMPANY_CACHE_TTL_MS,
  };
  return company;
}

export async function updateCompanySettings(userId: string, data: any) {
  let company = await CompanySettings.findOne();
  if (!company) {
    const newInsta = data.instagram ?? data.insta ?? '';
    const newAddress = data.address ?? data.office ?? data.officeAddress ?? '';
    const newWhatsapp = data.whatsapp ?? data.whatsApp ?? data.wa ?? '';
    const newTiktok = data.tiktok ?? data.tikTok ?? '';
    const newTelegram = data.telegram ?? data.tg ?? '';
    const initData: any = {
      ...data,
      instagram: newInsta,
      insta: newInsta,
      address: newAddress,
      office: newAddress,
      whatsapp: newWhatsapp,
      tiktok: newTiktok,
      telegram: newTelegram,
    };
    if (userId && mongoose.isValidObjectId(userId)) {
      initData.updatedBy = userId;
    }
    company = new CompanySettings(initData);
  } else {
    if (data.companyName !== undefined) company.companyName = data.companyName;
    if (data.supportDisplayName !== undefined) company.supportDisplayName = data.supportDisplayName;
    if (data.description !== undefined) company.description = data.description;
    if (data.supportHours !== undefined) company.supportHours = data.supportHours;
    if (data.hotline !== undefined) company.hotline = data.hotline;
    if (data.email !== undefined) company.email = data.email;
    if (data.website !== undefined) company.website = data.website;
    if (data.facebook !== undefined) company.facebook = data.facebook;

    const newInsta = data.instagram !== undefined ? data.instagram : data.insta;
    if (newInsta !== undefined) {
      company.instagram = newInsta;
      company.insta = newInsta;
    }

    const newTiktok = data.tiktok !== undefined ? data.tiktok : data.tikTok;
    if (newTiktok !== undefined) company.tiktok = newTiktok;

    const newTelegram = data.telegram !== undefined ? data.telegram : data.tg;
    if (newTelegram !== undefined) company.telegram = newTelegram;

    const newWhatsapp = data.whatsapp !== undefined ? data.whatsapp : (data.whatsApp !== undefined ? data.whatsApp : data.wa);
    if (newWhatsapp !== undefined) company.whatsapp = newWhatsapp;

    const newAddress = data.address !== undefined ? data.address : (data.office !== undefined ? data.office : data.officeAddress);
    if (newAddress !== undefined) {
      company.address = newAddress;
      company.office = newAddress;
    }

    if (data.showHotline !== undefined) company.showHotline = Boolean(data.showHotline);
    if (data.showEmail !== undefined) company.showEmail = Boolean(data.showEmail);
    if (data.showWebsite !== undefined) company.showWebsite = Boolean(data.showWebsite);
    if (data.showFacebook !== undefined) company.showFacebook = Boolean(data.showFacebook);
    if (data.showInstagram !== undefined) company.showInstagram = Boolean(data.showInstagram);
    if (data.showTiktok !== undefined) company.showTiktok = Boolean(data.showTiktok);
    if (data.showTelegram !== undefined) company.showTelegram = Boolean(data.showTelegram);
    if (data.showWhatsapp !== undefined) company.showWhatsapp = Boolean(data.showWhatsapp);
    if (data.announcements !== undefined) company.announcements = data.announcements;
    if (data.offers !== undefined) company.offers = data.offers;
    if (userId && mongoose.isValidObjectId(userId)) {
      company.updatedBy = userId as any;
    }
  }
  company.markModified('whatsapp');
  company.markModified('instagram');
  company.markModified('insta');
  company.markModified('tiktok');
  company.markModified('telegram');
  company.markModified('address');
  company.markModified('office');
  company.markModified('announcements');
  company.markModified('offers');
  await company.save();
  cachedCompanySettings = {
    data: company.toJSON(),
    expiresAt: Date.now() + COMPANY_CACHE_TTL_MS,
  };

  // Broadcast real-time company:updated event
  try {
    const { getSocketIO } = await import('../../realtime/socket.server.js');
    const io = getSocketIO();
    if (io) {
      io.emit('company:updated', company);
    }
  } catch {
    // Non-blocking
  }

  return company;
}

