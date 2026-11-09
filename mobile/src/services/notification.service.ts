/**
 * notification.service.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Backward compatibility alias delegating to the unified DeviceNotificationService.
 * Ensures a single notification response listener across the entire application.
 */

import { DeviceNotificationService } from './device-notification.service';

class NotificationService {
  private static instance: NotificationService | null = null;

  public static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService();
    }
    return NotificationService.instance;
  }

  public async initialize(): Promise<string | null> {
    await DeviceNotificationService.init();
    return null;
  }

  public cleanup(): void {
    DeviceNotificationService.cleanup();
  }

  public getPushToken(): string | null {
    return null;
  }
}

export const notificationService = NotificationService.getInstance();
