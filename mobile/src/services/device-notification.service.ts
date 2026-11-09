/**
 * device-notification.service.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Cross-platform notification manager for Expo Go and production builds.
 *
 * Responsibilities:
 *  - Native Heads-Up Banner configuration (foreground & background alert handlers).
 *  - High-priority Android notification channels ('messages' & 'default').
 *  - System notification permission requests.
 *  - Immediate local notification triggers for real-time Socket.IO chat/broadcasts.
 *  - Active conversation tracking (prevents banner spam while in that conversation).
 *  - Tapped notification response listener (navigates to the relevant screen).
 *  - Interactive one-tap device notification testing in Expo Go.
 */

import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { router } from 'expo-router';
import { AppRoutes } from '../constants/routes';
import { getOrCreateDeviceId } from './token.service';
import { registerPushTokenApi } from '../api/user.api';

// ── Notification Handler Registration Helper ──────────────────────────────
function safeSetNotificationHandler(): void {
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch (err) {
    console.warn('[DeviceNotificationService] setNotificationHandler non-fatal warning:', err);
  }
}

// ── Active Conversation State ──────────────────────────────────────────────
let activeConversationId: string | null = null;

export function setActiveConversation(conversationId: string | null): void {
  activeConversationId = conversationId;
}

export function getActiveConversation(): string | null {
  return activeConversationId;
}

// ── Initialization State ───────────────────────────────────────────────────
let isInitialized = false;
let notificationResponseSubscription: Notifications.Subscription | null = null;
let lastNotificationTapTime = 0;

export class DeviceNotificationService {
  /**
   * Initialize notification channels, permissions, and response listeners.
   */
  static async init(): Promise<void> {
    if (isInitialized) return;
    isInitialized = true;

    try {
      safeSetNotificationHandler();

      // 1. Configure Android Notification Channels
      if (Platform.OS === 'android') {
        // High priority channel matching backend push.service.ts channelId: 'messages'
        await Notifications.setNotificationChannelAsync('messages', {
          name: 'Chat & Direct Messages',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#2563EB',
          sound: 'default',
          enableVibrate: true,
          showBadge: true,
        });

        await Notifications.setNotificationChannelAsync('default', {
          name: 'Company Announcements & Alerts',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#2563EB',
          sound: 'default',
          enableVibrate: true,
          showBadge: true,
        });
      }

      // 2. Request System Permissions
      const hasPermission = await this.requestPermissions();

      // 3. Register push token if available on real device
      if (hasPermission && Device.isDevice) {
        void this.registerPushTokenWithBackend();
      }

      // 4. Attach notification response listener (tapped banner navigation with debounce guard)
      if (!notificationResponseSubscription) {
        notificationResponseSubscription = Notifications.addNotificationResponseReceivedListener(
          (response) => {
            const now = Date.now();
            if (now - lastNotificationTapTime < 1000) {
              return; // Prevent duplicate navigation within 1 second
            }
            lastNotificationTapTime = now;

            const data = response?.notification?.request?.content?.data as Record<string, any> | undefined;
            if (data?.conversationId) {
              const activeConvId = getActiveConversation();
              // Prevent duplicate push if user is already viewing this thread
              if (activeConvId && activeConvId === String(data.conversationId)) {
                return;
              }

              router.push({
                pathname: AppRoutes.CONVERSATION as any,
                params: {
                  conversationId: String(data.conversationId),
                  userName: String(data.senderName ?? ''),
                },
              });
            } else if (data?.route && typeof data.route === 'string') {
              router.push(data.route as any);
            }
          },
        );
      }
    } catch (err: any) {
      console.warn('[DeviceNotificationService] Init error:', err?.message);
    }
  }

  /**
   * Clean up listener subscriptions.
   */
  static cleanup(): void {
    if (notificationResponseSubscription) {
      notificationResponseSubscription.remove();
      notificationResponseSubscription = null;
    }
    isInitialized = false;
  }

  /**
   * Request notification permissions from device OS.
   */
  static async requestPermissions(): Promise<boolean> {
    try {
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      return finalStatus === 'granted';
    } catch (err: any) {
      console.warn('[DeviceNotificationService] Permission request failed:', err?.message);
      return false;
    }
  }

  /**
   * Register push token with backend REST API if available.
   */
  static async registerPushTokenWithBackend(): Promise<void> {
    // In standalone Android APKs without google-services.json, attempting to fetch an FCM token
    // invokes FirebaseMessaging native bindings and terminates the process with IllegalStateException.
    // Real-time messages, notifications, and alerts are fully handled via Socket.IO.
    try {
      if (Platform.OS === 'android') {
        return;
      }
      const tokenResult = await Notifications.getExpoPushTokenAsync({
        projectId: 'd2d3d36b-5c63-4647-95af-25a77700b75a',
      }).catch((err) => {
        console.warn('[DeviceNotificationService] Push token acquisition skipped:', err?.message);
        return null;
      });
      if (tokenResult?.data) {
        const deviceId = await getOrCreateDeviceId();
        await registerPushTokenApi({
          deviceId,
          pushToken: tokenResult.data,
          platform: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
        });
      }
    } catch (err: any) {
      console.warn('[DeviceNotificationService] Push token registration skipped non-fatally:', err?.message);
    }
  } 

  /**
   * Trigger an immediate heads-up pop-up notification on the physical device.
   */
  static async triggerLocalNotification({
    title,
    body,
    data,
    channelId = 'messages',
  }: {
    title: string;
    body: string;
    data?: Record<string, any>;
    channelId?: string;
  }): Promise<string | null> {
    try {
      return await Notifications.scheduleNotificationAsync({
        content: {
          title,
          body,
          data: data ?? {},
          sound: 'default',
        },
        trigger: Platform.OS === 'android' ? { channelId } : null,
      });
    } catch (err: any) {
      console.warn('[DeviceNotificationService] Failed to schedule notification:', err?.message);
      return null;
    }
  }

  /**
   * Test action for Expo Go: fires a simulated live alert with sound and vibration.
   */
  static async triggerTestNotification(): Promise<boolean> {
    const hasPermission = await this.requestPermissions();
    if (!hasPermission) return false;

    await this.triggerLocalNotification({
      title: '🔔 Test Notification',
      body: 'Your device pop-up banner, sound, and vibration are working properly in Expo Go!',
      data: { test: true },
      channelId: 'messages',
    });
    return true;
  }
}
