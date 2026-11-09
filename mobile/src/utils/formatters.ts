/**
 * formatters.ts — Shared Formatting Utilities (Single Source of Truth).
 *
 * Eliminates repeated .slice(0, 2).toUpperCase() and inconsistent status styling.
 */

import { ROLE_LABELS } from '../constants/roles';
import { API_CONFIG } from '../config/env';
import type { UserRole } from '../types/user.types';
import type { TicketStatus } from '../types/message.types';

/** Extract 2-letter uppercase initials from full name or email */
export function getInitials(nameOrEmail?: string): string {
  if (!nameOrEmail || typeof nameOrEmail !== 'string') return '??';
  const clean = nameOrEmail.trim();
  if (!clean) return '??';

  const parts = clean.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

/** Format ticket / thread status to display label */
export function formatTicketStatus(status: TicketStatus | string): string {
  switch (status?.toLowerCase()) {
    case 'open':
      return 'OPEN';
    case 'pending':
      return 'PENDING';
    case 'resolved':
      return 'RESOLVED';
    default:
      return status?.toUpperCase() ?? 'UNKNOWN';
  }
}

/** Get human-friendly role name */
export function formatRoleLabel(role: UserRole): string {
  return ROLE_LABELS[role] ?? role;
}

/**
 * Resolves a stored avatarKey into a full accessible URL for <Image source={{ uri }}>.
 * Handles:
 *  - Relative static paths: "/uploads/avatars/avatar-123.jpg" -> "http://192.168.1.67:3000/uploads/avatars/avatar-123.jpg"
 *  - Remote cloud URLs: "https://..." or "http://..."
 *  - Base64 data URIs: "data:image/..."
 */
export function resolveAvatarUrl(avatarKey?: string | null): string | null {
  if (!avatarKey || typeof avatarKey !== 'string') return null;
  const clean = avatarKey.trim();
  if (!clean) return null;

  const origin = API_CONFIG.baseUrl.replace(/\/api\/v1\/?$/, '');

  if (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('data:')) {
    if (__DEV__ && clean.includes('/uploads/')) {
      return clean.replace(/^http:\/\/[^/]+/, origin);
    }
    return clean;
  }

  // Strip trailing /api/v1 from baseUrl to get the backend host origin
  const path = clean.startsWith('/') ? clean : `/${clean}`;
  return `${origin}${path}`;
}

/**
 * Resolves uploaded media URLs (relative /uploads/media/... or absolute).
 */
export function resolveMediaUrl(url?: string | null): string | null {
  if (!url || typeof url !== 'string') return null;
  const clean = url.trim();
  if (!clean) return null;

  const origin = API_CONFIG.baseUrl.replace(/\/api\/v1\/?$/, '');

  if (
    clean.startsWith('http://') ||
    clean.startsWith('https://') ||
    clean.startsWith('file://') ||
    clean.startsWith('content://') ||
    clean.startsWith('ph://') ||
    clean.startsWith('data:')
  ) {
    if (__DEV__ && clean.startsWith('http://') && clean.includes('/uploads/')) {
      return clean.replace(/^http:\/\/[^/]+/, origin);
    }
    return clean;
  }

  const path = clean.startsWith('/') ? clean : `/${clean}`;
  return `${origin}${path}`;
}

/**
 * Resolves the high-resolution (-hd) variant URL for zooming / saving in ImagePreviewModal.
 * Falls back to the standard resolved URL if the asset is not a local upload.
 */
export function resolveHighResMediaUrl(url?: string | null): string | null {
  const std = resolveMediaUrl(url);
  if (!std) return null;
  if (std.includes('/uploads/avatars/') || std.includes('/uploads/media/')) {
    if (/-hd\.[a-zA-Z0-9]+$/.test(std)) return std;
    return std.replace(/(\.[a-zA-Z0-9]+)$/, '-hd$1');
  }
  return std;
}



export const formatName = (
  name: string | null | undefined
): string => {
  if (typeof name !== "string") return "";

  const cleanedName = name
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

  if (!cleanedName) return "";

  return cleanedName.replace(/\b[a-z]/g, (char) =>
    char.toUpperCase()
  );
};

/**
 * Formats a conversation thread timestamp into user-friendly relative chat intervals:
 * - < 1 min: "now"
 * - < 60 mins: "X min" (e.g. "30 min")
 * - today: "X hr" (e.g. "1 hr", "2 hr")
 * - yesterday: "Yesterday"
 * - same year: "MMM d" (e.g. "Nov 6")
 * - older: "MMM d, yyyy"
 */
export function formatConversationTimestamp(dateInput?: string | Date | number | null): string {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (!date || isNaN(date.getTime())) return '';

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();

  // Under 60 seconds (or clock skew into future)
  if (diffMs < 60 * 1000) {
    return 'now';
  }

  const diffMinutes = Math.floor(diffMs / (60 * 1000));
  if (diffMinutes < 60) {
    return `${diffMinutes} min`;
  }

  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  const diffHours = Math.floor(diffMs / (60 * 60 * 1000));
  if (isToday) {
    return `${diffHours} hr`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) {
    return 'Yesterday';
  }

  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Checks whether two timestamps fall on different calendar days.
 */
export function isDifferentCalendarDay(
  dateA?: string | Date | number | null,
  dateB?: string | Date | number | null,
): boolean {
  if (!dateB) return false;
  if (!dateA) return true;
  const a = typeof dateA === 'string' || typeof dateA === 'number' ? new Date(dateA) : dateA;
  const b = typeof dateB === 'string' || typeof dateB === 'number' ? new Date(dateB) : dateB;
  if (isNaN(a.getTime()) || isNaN(b.getTime())) return false;

  return (
    a.getFullYear() !== b.getFullYear() ||
    a.getMonth() !== b.getMonth() ||
    a.getDate() !== b.getDate()
  );
}

/**
 * Formats a date separator pill header for chat threads (WhatsApp / Messenger / Instagram style):
 * - Today -> "Today"
 * - Yesterday -> "Yesterday"
 * - Within last 6 days -> "Friday, Nov 6"
 * - Same year -> "Nov 6"
 * - Older -> "Nov 6, 2025"
 */
export function formatDateSeparatorLabel(dateInput?: string | Date | number | null): string {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (!date || isNaN(date.getTime())) return '';

  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) return 'Today';

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) return 'Yesterday';

  const diffDays = Math.floor((now.getTime() - date.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays >= 0 && diffDays < 7) {
    return date.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
  }

  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }

  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

/**
 * Formats a message bubble timestamp with both day context and exact time:
 * - Today -> "Today, 9:00 AM"
 * - Yesterday -> "Yesterday, 9:00 AM"
 * - Within 6 days -> "Fri, 9:00 AM"
 * - Older -> "Nov 6, 9:00 AM"
 */
export function formatChatBubbleTimestamp(dateInput?: string | Date | number | null): string {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (!date || isNaN(date.getTime())) return '';

  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const now = new Date();

  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return `Today, ${timeStr}`;
  }

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const isYesterday =
    date.getDate() === yesterday.getDate() &&
    date.getMonth() === yesterday.getMonth() &&
    date.getFullYear() === yesterday.getFullYear();

  if (isYesterday) {
    return `Yesterday, ${timeStr}`;
  }

  const diffDays = Math.floor((now.getTime() - date.getTime()) / (24 * 60 * 60 * 1000));
  if (diffDays >= 0 && diffDays < 7) {
    const weekday = date.toLocaleDateString('en-US', { weekday: 'short' });
    return `${weekday}, ${timeStr}`;
  }

  const dayStr = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${dayStr}, ${timeStr}`;
}

/**
 * Formats a "Seen" receipt timestamp (Messenger / Instagram style):
 * - < 1 min -> "just now"
 * - Today -> "Today, 9:05 AM"
 * - Yesterday -> "Yesterday, 9:05 AM"
 * - Older -> "Nov 6, 9:05 AM"
 */
export function formatSeenStatusTimestamp(dateInput?: string | Date | number | null): string {
  if (!dateInput) return '';
  const date = typeof dateInput === 'string' || typeof dateInput === 'number' ? new Date(dateInput) : dateInput;
  if (!date || isNaN(date.getTime())) return '';

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  if (diffMs < 60 * 1000) {
    return 'just now';
  }

  return formatChatBubbleTimestamp(date);
}
