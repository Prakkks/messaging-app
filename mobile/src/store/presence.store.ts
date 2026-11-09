/**
 * presence.store.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Real-time presence state store (Zustand).
 * Single source of truth for online/offline user states and active user lists.
 * Connects to Socket.IO, listens for live presence events, and provides O(1)
 * online status lookups for user cards and profile sheets.
 */

import { create } from 'zustand';
import {
  socketService,
  type ActiveUserSummary,
  type UserOfflinePayload,
} from '../services/socket.service';
import { fetchActiveUsersApi } from '../api/user.api';

interface PresenceState {
  activeUsers: ActiveUserSummary[];
  onlineUserIds: Record<string, boolean>;
  isInitialized: boolean;

  initialize: () => Promise<void>;
  reset: () => void;
  isUserOnline: (userId?: string) => boolean;
}

export const usePresenceStore = create<PresenceState>((set, get) => ({
  activeUsers: [],
  onlineUserIds: {},
  isInitialized: false,

  initialize: async () => {
    // 1. Start socket connection immediately in parallel with REST hydration
    const socketPromise = socketService.connect();

    // 2. Initial REST hydration so UI immediately displays active users
    try {
      const initialUsers = await fetchActiveUsersApi();
      const onlineMap: Record<string, boolean> = {};
      for (const u of initialUsers) {
        onlineMap[u.userId] = true;
      }
      set({
        activeUsers: initialUsers,
        onlineUserIds: onlineMap,
        isInitialized: true,
      });
    } catch {
      // Continue even if REST fails; socket will hydrate state
    }

    // 3. Await socket connection and bind real-time presence events
    const socket = await socketPromise;
    if (!socket) return;

    // Remove existing listeners before binding to avoid duplicates
    socket.off('presence:state');
    socket.off('presence:user_online');
    socket.off('presence:user_offline');

    // 3. Bind real-time presence events
    socket.on('presence:state', (users: ActiveUserSummary[]) => {
      const map: Record<string, boolean> = {};
      for (const u of users) {
        map[u.userId] = true;
      }
      set({ activeUsers: users, onlineUserIds: map, isInitialized: true });
    });

    socket.on('presence:user_online', (user: ActiveUserSummary) => {
      set((state) => {
        const filtered = state.activeUsers.filter((u) => u.userId !== user.userId);
        return {
          activeUsers: [user, ...filtered],
          onlineUserIds: {
            ...state.onlineUserIds,
            [user.userId]: true,
          },
        };
      });
    });

    socket.on('presence:user_offline', (payload: UserOfflinePayload) => {
      set((state) => {
        const nextMap = { ...state.onlineUserIds };
        delete nextMap[payload.userId];

        return {
          activeUsers: state.activeUsers.filter((u) => u.userId !== payload.userId),
          onlineUserIds: nextMap,
        };
      });
    });

    set({ isInitialized: true });
  },

  reset: () => {
    socketService.disconnect();
    set({
      activeUsers: [],
      onlineUserIds: {},
      isInitialized: false,
    });
  },

  isUserOnline: (userId?: string) => {
    if (!userId) return false;
    return Boolean(get().onlineUserIds[userId]);
  },
}));

