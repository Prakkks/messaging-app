/**
 * mock-data.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Decoupled mock data for UI preview across Customer, Admin, and Super Admin.
 *
 * Supports:
 *  - Active Users story reel (Instagram-style)
 *  - Unified Directory (Customers, Admins, Superadmins)
 *  - Distinct Account Status (Active, Pending, Suspended) vs Online Presence
 *  - Full-screen conversations & in-thread message search
 */

import type {
  UserRole,
  PresenceStatus,
  AccountStatus,
  DirectoryUser,
  ChatMessage,
  CustomerChatThread,
  AdminInboxThread,
} from '../types/index';
import { colors } from '../theme/tokens/colors';

export type { PresenceStatus, AccountStatus, DirectoryUser, ChatMessage, CustomerChatThread, AdminInboxThread };

export const MOCK_ACTIVE_USERS: DirectoryUser[] = [
  {
    id: 'user-0',
    name: 'You',
    username: 'alex.rivera',
    email: 'alex.rivera@example.com',
    role: 'CUSTOMER',
    presence: 'online',
    accountStatus: 'ACTIVE',
    lastActive: 'Now',
    avatarInitials: 'YOU',
    avatarBg: colors.teal[600],
  },
  {
    id: 'user-1',
    name: 'Elena Rostova',
    username: 'elena.rostova',
    email: 'elena.rostova@example.com',
    role: 'CUSTOMER',
    presence: 'online',
    accountStatus: 'ACTIVE',
    lastActive: 'Now',
    avatarInitials: 'ER',
    avatarBg: colors.sky[600],
  },
  {
    id: 'user-2',
    name: 'Marcus Vance',
    username: 'marcus.vance',
    email: 'marcus.vance@nexus.internal',
    role: 'SUPER_ADMIN',
    presence: 'online',
    accountStatus: 'ACTIVE',
    lastActive: '2m ago',
    avatarInitials: 'MV',
    avatarBg: colors.purple[600],
  },
  {
    id: 'user-3',
    name: 'Sarah Connor',
    username: 'sarah.connor',
    email: 'sarah.connor@nexus.internal',
    role: 'ADMIN',
    presence: 'idle',
    accountStatus: 'ACTIVE',
    lastActive: '12m ago',
    avatarInitials: 'SC',
    avatarBg: colors.sky[700],
  },
  {
    id: 'user-4',
    name: 'Alex Rivera',
    username: 'alex.rivera',
    email: 'alex.rivera@example.com',
    role: 'CUSTOMER',
    presence: 'online',
    accountStatus: 'ACTIVE',
    lastActive: '5m ago',
    avatarInitials: 'AR',
    avatarBg: colors.teal[600],
  },
  {
    id: 'user-5',
    name: 'James Wilson',
    username: 'j.wilson',
    email: 'j.wilson@nexus.internal',
    role: 'ADMIN',
    presence: 'offline',
    accountStatus: 'ACTIVE',
    lastActive: '2h ago',
    avatarInitials: 'JW',
    avatarBg: colors.slate[600],
  },
];

export const MOCK_DIRECTORY_USERS: DirectoryUser[] = [
  {
    id: 'CUST-7821',
    name: 'Alex Rivera',
    username: 'alex.rivera',
    email: 'alex.rivera@example.com',
    role: 'CUSTOMER',
    presence: 'online',
    accountStatus: 'ACTIVE',
    lastActive: '5m ago',
    avatarInitials: 'AR',
    avatarBg: colors.teal[600],
    companyOrDept: 'Acme Global',
  },
  {
    id: 'CUST-5219',
    name: 'Samantha Lee',
    username: 'samantha.l',
    email: 'samantha.l@example.com',
    role: 'CUSTOMER',
    presence: 'online',
    accountStatus: 'ACTIVE',
    lastActive: '18m ago',
    avatarInitials: 'SL',
    avatarBg: colors.blue[600],
    companyOrDept: 'Starlight Tech',
  },
  {
    id: 'CUST-3904',
    name: 'Robert Vance',
    username: 'robert.vance',
    email: 'r.vance@vancerefrig.com',
    role: 'CUSTOMER',
    presence: 'idle',
    accountStatus: 'PENDING',
    lastActive: 'Yesterday',
    avatarInitials: 'RV',
    avatarBg: colors.amber[600],
    companyOrDept: 'Vance Refrigeration',
  },
  {
    id: 'CUST-2041',
    name: 'David Kim',
    username: 'david.kim',
    email: 'david.kim@example.org',
    role: 'CUSTOMER',
    presence: 'offline',
    accountStatus: 'SUSPENDED',
    lastActive: 'Oct 28',
    avatarInitials: 'DK',
    avatarBg: colors.slate[500],
    companyOrDept: 'Apex Dynamics',
  },
  {
    id: 'ADM-0412',
    name: 'Sarah Connor',
    username: 'sarah.connor',
    email: 'sarah.connor@nexus.internal',
    role: 'ADMIN',
    presence: 'online',
    accountStatus: 'ACTIVE',
    lastActive: 'Now',
    avatarInitials: 'SC',
    avatarBg: colors.sky[700],
    companyOrDept: 'Tier 2 Customer Ops',
  },
  {
    id: 'ADM-0109',
    name: 'James Wilson',
    username: 'j.wilson',
    email: 'j.wilson@nexus.internal',
    role: 'ADMIN',
    presence: 'offline',
    accountStatus: 'ACTIVE',
    lastActive: '2h ago',
    avatarInitials: 'JW',
    avatarBg: colors.slate[600],
    companyOrDept: 'Escalations & QA',
  },
  {
    id: 'SAD-0001',
    name: 'Marcus Vance',
    username: 'marcus.vance',
    email: 'marcus.vance@nexus.internal',
    role: 'SUPER_ADMIN',
    presence: 'online',
    accountStatus: 'ACTIVE',
    lastActive: 'Now',
    avatarInitials: 'MV',
    avatarBg: colors.purple[600],
    companyOrDept: 'Platform Operations',
  },
];

// ── Customer Mock Conversation ────────────────────────────────────────────────

export const MOCK_CUSTOMER_THREAD: CustomerChatThread = {
  id: 'conv-main-001',
  companyName: 'Nexus Official Support',
  isOnline: true,
  unreadCount: 2,
  lastMessage: {
    id: 'msg-4',
    text: 'Your support ticket #NX-9421 has been escalated to senior engineers.',
    sender: 'agent',
    timestamp: '11:28 AM',
    isRead: false,
  },
  messages: [
    {
      id: 'msg-1',
      text: 'Hello Alex! Welcome to Nexus Customer Support. How can we help you today?',
      sender: 'agent',
      timestamp: '10:15 AM',
      isRead: true,
    },
    {
      id: 'msg-2',
      text: 'Hi team, I had a question regarding our monthly quota upgrade.',
      sender: 'customer',
      timestamp: '10:18 AM',
      isRead: true,
    },
    {
      id: 'msg-3',
      text: 'Sure! Upgrades take effect immediately once confirmed by your company admin.',
      sender: 'agent',
      timestamp: '10:20 AM',
      isRead: true,
    },
    {
      id: 'msg-4',
      text: 'Your support ticket #NX-9421 has been escalated to senior engineers.',
      sender: 'agent',
      timestamp: '11:28 AM',
      isRead: false,
    },
  ],
};

export const MOCK_COMPANY_INFO = {
  name: 'Nexus Technologies Ltd.',
  description: 'Next-generation enterprise communication & cloud solutions.',
  supportHours: 'Mon – Sat: 8:00 AM – 9:00 PM EST',
  hotline: '+1 (800) 555-0199',
  email: 'support@nexustechnologies.io',
  website: 'https://nexustechnologies.io',
  facebook: 'https://facebook.com/nexustechnologies',
  address: '100 Innovation Way, Suite 400, New York, NY 10001',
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
};

// ── Admin Mock Data ───────────────────────────────────────────────────────────

export const MOCK_ADMIN_INBOX: AdminInboxThread[] = [
  {
    id: 'thread-1',
    customerName: 'Alex Rivera',
    customerId: 'CUST-7821',
    lastMessage: 'Your support ticket #NX-9421 has been escalated to senior engineers.',
    timestamp: '11:28 AM',
    unreadCount: 2,
    status: 'open',
  },
  {
    id: 'thread-2',
    customerName: 'Samantha Lee',
    customerId: 'CUST-5219',
    lastMessage: 'Thank you so much! Everything is functioning normally again.',
    timestamp: '10:45 AM',
    unreadCount: 0,
    status: 'resolved',
  },
  {
    id: 'thread-3',
    customerName: 'Robert Vance',
    customerId: 'CUST-3904',
    lastMessage: 'Waiting on approval from accounting department.',
    timestamp: 'Yesterday',
    unreadCount: 1,
    status: 'pending',
  },
  {
    id: 'thread-4',
    customerName: 'Elena Rostova',
    customerId: 'CUST-8102',
    lastMessage: 'Could you please resend the invoice for October?',
    timestamp: 'Nov 3',
    unreadCount: 0,
    status: 'open',
  },
];
