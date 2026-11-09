/**
 * push.service.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Background Push Notification Service using Expo Push API.
 * Dispatches high-priority push notifications to devices when the user is
 * offline or has the app closed/backgrounded.
 *
 * Scalability (10k+ Customers):
 *  - Automatically chunks push payloads into batches of 100 per Expo Push API
 *    specification (https://docs.expo.dev/push-notifications/sending-notifications/).
 *  - Provides `extractUserPushPayloads` to build push payloads directly from
 *    pre-fetched lean user documents without N+1 `User.findById` queries.
 */

import { User } from '../models/User.model.js';

export interface PushNotificationPayload {
  to: string; // ExponentPushToken[...]
  title: string;
  body: string;
  data?: Record<string, unknown>;
  badge?: number;
}

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** Expo Push API maximum messages per single HTTP request */
const EXPO_PUSH_CHUNK_SIZE = 100;

/**
 * Validates whether a token is a valid Expo push token format.
 */
export function isExpoPushToken(token?: string | null): boolean {
  if (!token || typeof token !== 'string') return false;
  return token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken[');
}

/**
 * Extracts valid push notification payloads from an already-loaded user object
 * without performing any database queries.
 */
export function extractUserPushPayloads(
  user: { devices?: Array<{ pushToken?: string | null }> | null },
  title: string,
  body: string,
  data?: Record<string, unknown>,
  badge?: number,
): PushNotificationPayload[] {
  if (!user?.devices || !Array.isArray(user.devices) || user.devices.length === 0) {
    return [];
  }

  const payloads: PushNotificationPayload[] = [];
  const seenTokens = new Set<string>();

  for (const device of user.devices) {
    const token = device?.pushToken;
    if (token && isExpoPushToken(token) && !seenTokens.has(token)) {
      seenTokens.add(token);
      payloads.push({
        to: token,
        title,
        body,
        data,
        badge,
      });
    }
  }

  return payloads;
}

/**
 * Sends one or more push notifications via the Expo Push API, automatically
 * chunked into batches of 100 to respect Expo's rate and payload limits.
 * Non-blocking, fails gracefully without crashing the request loop.
 */
export async function sendPushNotifications(
  notifications: PushNotificationPayload[],
): Promise<void> {
  const validMessages = notifications
    .filter((n) => isExpoPushToken(n.to))
    .map((n) => ({
      to: n.to,
      sound: 'default',
      title: n.title,
      body: n.body,
      data: n.data ?? {},
      priority: 'high',
      channelId: 'messages',
      badge: n.badge,
    }));

  if (validMessages.length === 0) return;

  for (let i = 0; i < validMessages.length; i += EXPO_PUSH_CHUNK_SIZE) {
    const chunk = validMessages.slice(i, i + EXPO_PUSH_CHUNK_SIZE);
    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(chunk),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.warn('[PushService] Expo Push API responded with status', response.status, errorText);
      }
    } catch (err: any) {
      console.warn('[PushService] Failed to send push notification chunk:', err?.message);
    }
  }
}

/**
 * Dispatches a push notification to all active devices registered to a specific user.
 * Used for 1-on-1 chat messages. For bulk broadcasts, use `extractUserPushPayloads`
 * + `sendPushNotifications` to avoid N+1 database queries.
 */
export async function notifyUserDevices(
  userId: string,
  title: string,
  body: string,
  data?: Record<string, unknown>,
): Promise<void> {
  try {
    const user = await User.findById(userId).select('devices').lean();
    if (!user) return;

    const messages = extractUserPushPayloads(user, title, body, data);
    if (messages.length > 0) {
      void sendPushNotifications(messages);
    }
  } catch (err: any) {
    console.warn(`[PushService] Failed to notify devices for user ${userId}:`, err?.message);
  }
}
