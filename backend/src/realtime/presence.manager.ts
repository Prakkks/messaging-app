/**
 * presence.manager.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Centralized, scalable presence management service.
 * Tracks active sockets per user, handles multi-device connection multiplexing,
 * debounces network drops to prevent status flapping, and syncs lastActiveAt to MongoDB.
 */

import { User } from '../models/User.model.js';
import type { ActiveUserSummary, UserOfflinePayload } from './socket.types.js';

export class PresenceManager {
  private static instance: PresenceManager | null = null;

  /** Map<userId, Set<socketId>>: supports multiple devices per user */
  private readonly userSockets = new Map<string, Set<string>>();

  /** Map<userId, ActiveUserSummary>: quick retrieval for state dumps */
  private readonly activeUsers = new Map<string, ActiveUserSummary>();

  /** Map<userId, NodeJS.Timeout>: prevents offline flapping on brief network loss */
  private readonly disconnectDebounceTimers = new Map<string, NodeJS.Timeout>();

  /** 4-second grace period for network handoffs (WiFi <-> LTE) */
  private readonly DISCONNECT_DEBOUNCE_MS = 4_000;

  private constructor() {}

  public static getInstance(): PresenceManager {
    if (!PresenceManager.instance) {
      PresenceManager.instance = new PresenceManager();
    }
    return PresenceManager.instance;
  }

  /**
   * Register a socket connection for a user.
   * Returns true if the user transitioned from offline -> online (first active socket).
   */
  public registerSocket(
    userId: string,
    socketId: string,
    summary: ActiveUserSummary,
  ): boolean {
    // If a disconnect debounce timer was running for this user, cancel it
    const pendingTimer = this.disconnectDebounceTimers.get(userId);
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      this.disconnectDebounceTimers.delete(userId);
    }

    let sockets = this.userSockets.get(userId);
    const isNewOnline = !sockets || sockets.size === 0;

    if (!sockets) {
      sockets = new Set<string>();
      this.userSockets.set(userId, sockets);
    }

    sockets.add(socketId);
    this.activeUsers.set(userId, {
      ...summary,
      lastActiveAt: new Date().toISOString(),
    });

    if (isNewOnline) {
      // Async update in Mongo without blocking socket handshake
      void User.findByIdAndUpdate(userId, { lastActiveAt: new Date() }).catch((err) => {
        console.warn(`[PresenceManager] Failed to update lastActiveAt for ${userId}:`, err?.message);
      });
    }

    return isNewOnline;
  }

  /**
   * Unregister a socket connection for a user.
   * If all sockets for this user are closed, begins a grace-period debounce before
   * marking them offline and triggering onOffline callback.
   */
  public unregisterSocket(
    userId: string,
    socketId: string,
    onOffline: (payload: UserOfflinePayload, role?: string) => void,
  ): void {
    const sockets = this.userSockets.get(userId);
    if (!sockets) return;

    sockets.delete(socketId);

    // If user still has other active sockets (e.g. tablet still open), remain online
    if (sockets.size > 0) return;

    // Last socket disconnected — begin debounce timer
    const existingTimer = this.disconnectDebounceTimers.get(userId);
    if (existingTimer) clearTimeout(existingTimer);

    const timer = setTimeout(() => {
      this.disconnectDebounceTimers.delete(userId);

      // Verify still no active sockets
      const currentSockets = this.userSockets.get(userId);
      if (!currentSockets || currentSockets.size === 0) {
        const userRole = this.activeUsers.get(userId)?.role;
        this.userSockets.delete(userId);
        this.activeUsers.delete(userId);

        const lastActiveAt = new Date().toISOString();

        // Update Mongo user document
        void User.findByIdAndUpdate(userId, { lastActiveAt: new Date() }).catch((err) => {
          console.warn(`[PresenceManager] Failed to persist offline time for ${userId}:`, err?.message);
        });

        onOffline({ userId, lastActiveAt }, userRole);
      }
    }, this.DISCONNECT_DEBOUNCE_MS);

    this.disconnectDebounceTimers.set(userId, timer);
  }

  /**
   * Update heartbeat timestamp for an active user.
   */
  public touchHeartbeat(userId: string): void {
    const user = this.activeUsers.get(userId);
    if (user) {
      user.lastActiveAt = new Date().toISOString();
    }
  }

  /**
   * Returns list of currently active users (bounded to prevent huge payloads at 10k+ scale).
   */
  public getActiveUsers(limit = 500): ActiveUserSummary[] {
    const all = Array.from(this.activeUsers.values());
    return all.length > limit ? all.slice(0, limit) : all;
  }

  /**
   * Returns only online ADMIN and SUPER_ADMIN users for Customer presence checks.
   * Ensures customers never download 10,000 other customers' presence records.
   */
  public getActiveStaffUsers(): ActiveUserSummary[] {
    const staff: ActiveUserSummary[] = [];
    for (const u of this.activeUsers.values()) {
      if (u.role === 'ADMIN' || u.role === 'SUPER_ADMIN') {
        staff.push(u);
      }
    }
    return staff;
  }

  /**
   * Check if a specific user is currently connected.
   */
  public isUserOnline(userId: string): boolean {
    const sockets = this.userSockets.get(userId);
    return Boolean(sockets && sockets.size > 0);
  }

  /**
   * Cleanup all timers on graceful shutdown.
   */
  public destroy(): void {
    for (const timer of this.disconnectDebounceTimers.values()) {
      clearTimeout(timer);
    }
    this.disconnectDebounceTimers.clear();
    this.userSockets.clear();
    this.activeUsers.clear();
  }
}

export const presenceManager = PresenceManager.getInstance();

