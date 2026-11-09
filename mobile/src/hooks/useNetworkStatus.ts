/**
 * useNetworkStatus.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * React hook tracking real-time network and server connection status.
 *
 * Provides:
 *  - isConnected: whether device has active network & server connection.
 *  - isOffline: true when disconnected / waiting for network.
 *  - showConnectedBanner: flashes true for 2s after recovering connection.
 */

import { useState, useEffect, useRef } from 'react';
import { networkService } from '../services/network.service';

export function useNetworkStatus() {
  const [isConnected, setIsConnected] = useState<boolean>(networkService.getIsConnected());
  const [showConnectedBanner, setShowConnectedBanner] = useState(false);
  const wasDisconnectedRef = useRef(false);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return networkService.subscribe(({ isConnected: connected }) => {
      setIsConnected(connected);

      if (!connected) {
        wasDisconnectedRef.current = true;
        if (hideTimerRef.current) {
          clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
        setShowConnectedBanner(false);
      } else if (wasDisconnectedRef.current) {
        // Just transitioned from offline to online: briefly display "Back online"
        wasDisconnectedRef.current = false;
        setShowConnectedBanner(true);
        hideTimerRef.current = setTimeout(() => {
          setShowConnectedBanner(false);
          hideTimerRef.current = null;
        }, 2200);
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  return {
    isConnected,
    isOffline: !isConnected,
    showConnectedBanner,
  };
}

