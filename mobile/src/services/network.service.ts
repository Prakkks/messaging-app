/**
 * network.service.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Real-time connectivity monitor.
 *
 * Capabilities:
 *  - Blends WebSocket connection states and active HTTP health probes.
 *  - Immediately reacts when requests fail with a network error.
 *  - Polls lightweight /health when offline to quickly detect recovery.
 *  - Broadcasts status changes to React hooks and UI banners.
 */

import { socketService } from './socket.service';
import { API_CONFIG } from '../config/env';

export interface NetworkStatus {
  isConnected: boolean;
}

type StatusListener = (status: NetworkStatus) => void;

class NetworkService {
  private static instance: NetworkService | null = null;
  private isConnected: boolean = true;
  private listeners: Set<StatusListener> = new Set();
  private pollInterval: ReturnType<typeof setInterval> | null = null;
  private isChecking: boolean = false;

  private constructor() {
    this.isConnected = socketService.isConnected();

    // Listen to real-time socket connection transitions
    socketService.onConnectionChange((connected) => {
      if (connected) {
        this.markConnected();
      } else {
        this.markDisconnected();
      }
    });
  }

  public static getInstance(): NetworkService {
    if (!NetworkService.instance) {
      NetworkService.instance = new NetworkService();
    }
    return NetworkService.instance;
  }

  public getIsConnected(): boolean {
    return this.isConnected;
  }

  public subscribe(listener: StatusListener): () => void {
    this.listeners.add(listener);
    listener({ isConnected: this.isConnected });
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const payload: NetworkStatus = { isConnected: this.isConnected };
    this.listeners.forEach((fn) => {
      try {
        fn(payload);
      } catch {
        // Non-blocking
      }
    });
  }

  public markConnected(): void {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    if (!this.isConnected) {
      this.isConnected = true;
      this.notify();
    }
  }

  public markDisconnected(): void {
    if (this.isConnected) {
      this.isConnected = false;
      this.notify();
    }
    this.startOfflinePolling();
  }

  /**
   * Fast probe to verify if the server or internet is actually reachable.
   */
  public async checkHealth(): Promise<boolean> {
    if (this.isChecking) return this.isConnected;
    this.isChecking = true;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      const healthUrl = `${API_CONFIG.baseUrl}/health`;
      const res = await fetch(healthUrl, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (res.ok || res.status < 500) {
        this.markConnected();
        void socketService.connect();
        return true;
      }
      this.markDisconnected();
      return false;
    } catch {
      this.markDisconnected();
      return false;
    } finally {
      this.isChecking = false;
    }
  }

  private startOfflinePolling(): void {
    if (this.pollInterval) return;

    // Periodically probe health every 3.5 seconds when offline
    this.pollInterval = setInterval(() => {
      void this.checkHealth();
    }, 3500);
  }
}

export const networkService = NetworkService.getInstance();

