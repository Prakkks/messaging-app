/**
 * socket.server.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Socket.IO server initialization, JWT authentication handshake middleware,
 * room subscriptions, and real-time event broadcasting.
 */

import { Server as HttpServer } from 'node:http';
import { Server, Socket } from 'socket.io';
import { env } from '../config/env.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { User } from '../models/User.model.js';
import { Conversation } from '../models/Conversation.model.js';
import { AccountStatus } from '../models/types/enums.js';
import { presenceManager } from './presence.manager.js';
import {
  markConversationRead,
  markConversationsDeliveredForUser,
} from '../modules/conversation/conversation.service.js';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData,
  ActiveUserSummary,
} from './socket.types.js';

export type AppSocketServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

export type AppSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  InterServerEvents,
  SocketData
>;

let io: AppSocketServer | null = null;

const PRESENCE_STAFF_ROOM = 'presence:staff';
const PRESENCE_CUSTOMERS_ROOM = 'presence:customers';

export function initSocketServer(httpServer: HttpServer): AppSocketServer {
  io = new Server<ClientToServerEvents, ServerToClientEvents, InterServerEvents, SocketData>(
    httpServer,
    {
      cors: {
        origin: true, // Allow any origin for mobile, emulator, and new LAN devices
        credentials: true,
      },
      pingTimeout: 20_000,
      pingInterval: 10_000,
      transports: ['websocket', 'polling'],
    },
  );

  // ── JWT Handshake Authentication Middleware ────────────────────────────────
  io.use(async (socket: AppSocket, next) => {
    try {
      // Extract bearer token from auth payload or headers
      const rawToken =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '');

      if (!rawToken || typeof rawToken !== 'string') {
        return next(new Error('Authentication required: Token missing'));
      }

      // Verify access token signature and expiration
      const payload = verifyAccessToken(rawToken);

      // Verify user in database and ensure account is active
      const userDoc = await User.findById(payload.sub).select(
        '_id username displayName role avatarKey accountStatus',
      );

      if (!userDoc) {
        return next(new Error('Authentication failed: User not found'));
      }

      if (userDoc.accountStatus !== AccountStatus.ACTIVE) {
        return next(new Error(`Account is ${userDoc.accountStatus.toLowerCase()}`));
      }

      // Attach typed user context to socket instance
      socket.data.user = {
        userId: userDoc._id.toString(),
        role: userDoc.role,
        username: userDoc.username,
        displayName: userDoc.displayName,
        avatarKey: userDoc.avatarKey,
      };

      next();
    } catch (err: any) {
      console.warn('[Socket Auth] Authentication failed:', err?.message);
      next(new Error('Authentication failed: Invalid or expired token'));
    }
  });

  // ── Connection Handling ────────────────────────────────────────────────────
  io.on('connection', (socket: AppSocket) => {
    const user = socket.data.user;
    if (!user) {
      socket.disconnect(true);
      return;
    }

    const { userId, username, displayName, role, avatarKey } = user;

    // Join personal room for targeted push notifications & direct chats
    void socket.join(`user:${userId}`);

    // If Admin or Super Admin, join 'admins' and staff presence room
    const isStaff = role === 'ADMIN' || role === 'SUPER_ADMIN';
    if (isStaff) {
      void socket.join('admins');
      void socket.join(PRESENCE_STAFF_ROOM);
    } else {
      void socket.join(PRESENCE_CUSTOMERS_ROOM);
    }

    const userSummary: ActiveUserSummary = {
      userId,
      username,
      displayName,
      role,
      avatarKey,
      lastActiveAt: new Date().toISOString(),
    };

    // Register active socket connection
    const transitionedToOnline = presenceManager.registerSocket(
      userId,
      socket.id,
      userSummary,
    );

    // Announce online transition without O(N^2) customer broadcast storm:
    // - Staff always see everyone going online
    // - Customers only need to know when a Staff member (ADMIN / SUPER_ADMIN) goes online
    if (transitionedToOnline && io) {
      socket.to(PRESENCE_STAFF_ROOM).emit('presence:user_online', userSummary);
      if (isStaff) {
        socket.to(PRESENCE_CUSTOMERS_ROOM).emit('presence:user_online', userSummary);
      }
    }

    // Send immediate snapshot: Staff get active users; Customers only get online Staff
    socket.emit(
      'presence:state',
      isStaff ? presenceManager.getActiveUsers() : presenceManager.getActiveStaffUsers(),
    );

    // Mark any pending undelivered messages to this user as Delivered now that they are online
    void markConversationsDeliveredForUser(userId, role);

    // ── Client Event Listeners ───────────────────────────────────────────────
    socket.on('presence:subscribe', () => {
      if (isStaff) {
        void socket.join(PRESENCE_STAFF_ROOM);
        socket.emit('presence:state', presenceManager.getActiveUsers());
      } else {
        void socket.join(PRESENCE_CUSTOMERS_ROOM);
        socket.emit('presence:state', presenceManager.getActiveStaffUsers());
      }
    });

    socket.on('presence:heartbeat', () => {
      presenceManager.touchHeartbeat(userId);
    });

    // ── Conversation & Messaging Listeners ──────────────────────────────────
    socket.on('conversation:join', (conversationId: string) => {
      if (conversationId && typeof conversationId === 'string') {
        void socket.join(`conv:${conversationId}`);
        void markConversationRead(conversationId, userId, role).catch(() => {});
      }
    });

    socket.on('conversation:read', (conversationId: string) => {
      if (conversationId && typeof conversationId === 'string') {
        void markConversationRead(conversationId, userId, role).catch(() => {});
      }
    });

    socket.on('conversation:leave', (conversationId: string) => {
      if (conversationId && typeof conversationId === 'string') {
        void socket.leave(`conv:${conversationId}`);
      }
    });

    socket.on('typing:start', async (conversationId: string) => {
      if (conversationId && typeof conversationId === 'string') {
        const payload = {
          conversationId,
          userId,
          username,
          displayName,
          isTyping: true,
        };
        let broadcaster = socket.to(`conv:${conversationId}`).to('admins');

        try {
          const conv = await Conversation.findById(conversationId)
            .select('customerId participantIds')
            .lean();
          if (conv?.customerId) {
            broadcaster = broadcaster.to(`user:${conv.customerId.toString()}`);
          }
          if (Array.isArray(conv?.participantIds)) {
            for (const pId of conv.participantIds) {
              if (pId && pId.toString() !== userId) {
                broadcaster = broadcaster.to(`user:${pId.toString()}`);
              }
            }
          }
        } catch {
          // Non-blocking
        }

        broadcaster.emit('typing:update', payload);
      }
    });

    socket.on('typing:stop', async (conversationId: string) => {
      if (conversationId && typeof conversationId === 'string') {
        const payload = {
          conversationId,
          userId,
          username,
          displayName,
          isTyping: false,
        };
        let broadcaster = socket.to(`conv:${conversationId}`).to('admins');

        try {
          const conv = await Conversation.findById(conversationId)
            .select('customerId participantIds')
            .lean();
          if (conv?.customerId) {
            broadcaster = broadcaster.to(`user:${conv.customerId.toString()}`);
          }
          if (Array.isArray(conv?.participantIds)) {
            for (const pId of conv.participantIds) {
              if (pId && pId.toString() !== userId) {
                broadcaster = broadcaster.to(`user:${pId.toString()}`);
              }
            }
          }
        } catch {
          // Non-blocking
        }

        broadcaster.emit('typing:update', payload);
      }
    });

    // ── Disconnection ────────────────────────────────────────────────────────
    socket.on('disconnect', (_reason) => {
      presenceManager.unregisterSocket(userId, socket.id, (offlinePayload, offlineRole) => {
        if (io) {
          io.to(PRESENCE_STAFF_ROOM).emit('presence:user_offline', offlinePayload);
          if (offlineRole === 'ADMIN' || offlineRole === 'SUPER_ADMIN') {
            io.to(PRESENCE_CUSTOMERS_ROOM).emit('presence:user_offline', offlinePayload);
          }
        }
      });
    });
  });

  console.log('✅ Realtime WebSocket server initialized');
  return io;
}

export function getSocketIO(): AppSocketServer {
  if (!io) {
    throw new Error('Socket.IO has not been initialized yet. Call initSocketServer first.');
  }
  return io;
}

export async function isUserInConversationRoom(userId: string, conversationId: string): Promise<boolean> {
  if (!io) return false;
  try {
    const roomName = `conv:${conversationId}`;
    const roomSockets = await io.in(roomName).fetchSockets();
    return roomSockets.some((s) => s.data?.user?.userId === userId);
  } catch {
    return false;
  }
}


