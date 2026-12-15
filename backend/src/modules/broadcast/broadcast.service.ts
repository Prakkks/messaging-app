import { Types } from 'mongoose';
import {
  Broadcast,
  BroadcastGroup,
  User,
  Conversation,
  Message,
  Notification,
  Role,
  AccountStatus,
  BroadcastStatus,
  MessageType,
  NotificationType,
  ConversationType,
  ConversationStatus,
} from '../../models/index.js';
import { messageExpiresAt } from '../../models/types/common.js';
import { ApiError } from '../../utils/ApiError.js';
import { getSocketIO } from '../../realtime/socket.server.js';
import {
  extractUserPushPayloads,
  sendPushNotifications,
  type PushNotificationPayload,
} from '../../services/push.service.js';
import type { RealtimeMessagePayload, ConversationUpdatedPayload } from '../../realtime/socket.types.js';

/** Number of recipients processed per batch chunk to keep RAM & event loop flat at 10k+ scale */
const BROADCAST_BATCH_SIZE = 200;
/** Pause in ms between chunks to let normal 1-on-1 chat & HTTP requests breathe */
const BATCH_YIELD_MS = 25;
/** Threshold above which broadcasts run asynchronously in background without blocking Admin HTTP request */
const ASYNC_DISPATCH_THRESHOLD = 50;

const TIER_POINTS_RANGE: Record<string, { min: number; max?: number }> = {
  // Current Customer Point System brackets
  GT_50: { min: 51 },
  GT_40: { min: 41, max: 50 },
  GT_10: { min: 11, max: 40 },
  LT_10: { min: 0, max: 10 },
  // Legacy tier compatibility
  BRONZE: { min: 0, max: 99 },
  SILVER: { min: 100, max: 499 },
  GOLD: { min: 500, max: 999 },
  PLATINUM: { min: 1000, max: 2499 },
  DIAMOND: { min: 2500 },
};

// ── 1. List Broadcast Groups ────────────────────────────────────────────────
export async function listBroadcastGroups(_userId: string) {
  const groups = await BroadcastGroup.find({})
    .populate('memberIds', '_id displayName username avatarKey role customerId accountStatus')
    .populate('createdBy', '_id displayName username avatarKey role')
    .sort({ createdAt: -1 });

  return groups;
}

// ── 2. Create Broadcast Group ───────────────────────────────────────────────
export async function createBroadcastGroup(
  userId: string,
  data: {
    name: string;
    description?: string;
    memberIds?: string[];
    isAllCustomers?: boolean;
  },
) {
  const userObjectId = new Types.ObjectId(userId);

  let memberObjectIds: Types.ObjectId[] = [];
  if (data.memberIds && Array.isArray(data.memberIds)) {
    memberObjectIds = data.memberIds.map((id) => new Types.ObjectId(id));
  }

  const group = await BroadcastGroup.create({
    name: data.name,
    description: data.description,
    createdBy: userObjectId,
    memberIds: memberObjectIds,
    isAllCustomers: Boolean(data.isAllCustomers),
  });

  const populated = await BroadcastGroup.findById(group._id)
    .populate('memberIds', '_id displayName username avatarKey role customerId accountStatus')
    .populate('createdBy', '_id displayName username avatarKey role');

  return populated;
}

// ── 3. Update Broadcast Group ───────────────────────────────────────────────
export async function updateBroadcastGroup(
  groupId: string,
  _userId: string,
  data: {
    name?: string;
    description?: string;
    memberIds?: string[];
    isAllCustomers?: boolean;
  },
) {
  const group = await BroadcastGroup.findById(groupId);
  if (!group) {
    throw ApiError.notFound('Broadcast group not found');
  }

  if (data.name !== undefined) group.name = data.name;
  if (data.description !== undefined) group.description = data.description;
  if (data.isAllCustomers !== undefined) group.isAllCustomers = data.isAllCustomers;
  if (data.memberIds !== undefined && Array.isArray(data.memberIds)) {
    group.memberIds = data.memberIds.map((id) => new Types.ObjectId(id));
  }

  await group.save();

  const populated = await BroadcastGroup.findById(group._id)
    .populate('memberIds', '_id displayName username avatarKey role customerId accountStatus')
    .populate('createdBy', '_id displayName username avatarKey role');

  return populated;
}

// ── 4. Delete Broadcast Group ───────────────────────────────────────────────
export async function deleteBroadcastGroup(groupId: string, _userId: string) {
  const group = await BroadcastGroup.findById(groupId);
  if (!group) {
    throw ApiError.notFound('Broadcast group not found');
  }

  await BroadcastGroup.findByIdAndDelete(groupId);
  return { success: true };
}

// ── 5. List Sent Broadcast History (Paginated, 30-day retention window) ──────
export async function listBroadcastHistory(options?: {
  page?: number;
  limit?: number;
  channel?: string;
  status?: string;
}) {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  const page = Math.max(1, Number(options?.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(options?.limit) || 15));
  const skip = (page - 1) * limit;

  const filter: Record<string, any> = {
    createdAt: { $gte: thirtyDaysAgo },
  };

  if (options?.channel === 'NOTIFICATION') {
    filter.channel = { $in: ['NOTIFICATION', 'BOTH', null] };
  } else if (options?.channel === 'MESSAGE') {
    filter.channel = { $in: ['MESSAGE', 'BOTH'] };
  }

  if (options?.status && options.status !== 'ALL') {
    filter.status = options.status;
  }

  const [items, total] = await Promise.all([
    Broadcast.find(filter)
      .populate('createdBy', '_id displayName username avatarKey role')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Broadcast.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasMore: page < totalPages,
    },
  };
}

// ── 5b. Delete / Dismiss a Broadcast History Record ────────────────────────
export async function deleteBroadcastHistory(broadcastId: string) {
  const bc = await Broadcast.findById(broadcastId);
  if (!bc) {
    throw ApiError.notFound('Broadcast history record not found');
  }
  await Broadcast.findByIdAndDelete(broadcastId);
  return { success: true };
}

export interface AudienceTargetFilter {
  groupId?: string;
  recipientIds?: string[];
  isAllCustomers?: boolean;
  targetTier?: 'GT_50' | 'GT_40' | 'GT_10' | 'LT_10' | 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM' | 'DIAMOND';
  minPoints?: number;
  maxPoints?: number;
}

function buildActiveCustomerPointsQuery(minPoints?: number, maxPoints?: number): Record<string, any> {
  const base: Record<string, any> = {
    role: Role.CUSTOMER,
    accountStatus: AccountStatus.ACTIVE,
  };
  const hasLower = minPoints !== undefined;
  const hasUpper = maxPoints !== undefined;
  const effectiveMin = hasLower ? minPoints! : 0;

  if (effectiveMin === 0 && hasUpper) {
    base.$or = [
      { customerPoints: { $gte: 0, $lte: maxPoints } },
      { customerPoints: { $exists: false } },
      { customerPoints: null },
    ];
  } else if (effectiveMin > 0 || hasUpper) {
    base.customerPoints = { $gte: effectiveMin };
    if (hasUpper) {
      base.customerPoints.$lte = maxPoints;
    }
  }
  return base;
}

/**
 * Shared customer audience resolver used by Broadcasts and Bulk Points.
 * Deduplicates across All Customers, Broadcast Group, Point Bracket, and explicit IDs.
 */
export async function resolveTargetCustomerIds(
  payload: AudienceTargetFilter,
  excludeUserId?: string,
): Promise<string[]> {
  const targetIdSet = new Set<string>();

  const addActiveCustomers = async () => {
    const allCustomers = await User.find({
      role: Role.CUSTOMER,
      accountStatus: AccountStatus.ACTIVE,
    })
      .select('_id')
      .lean();
    for (const c of allCustomers) {
      targetIdSet.add(c._id.toString());
    }
  };

  if (payload.isAllCustomers) {
    await addActiveCustomers();
  }

  if (payload.groupId) {
    const group = await BroadcastGroup.findById(payload.groupId).lean();
    if (!group) {
      throw ApiError.notFound('Selected group not found');
    }
    if (group.isAllCustomers) {
      await addActiveCustomers();
    } else if (group.memberIds && group.memberIds.length > 0) {
      for (const mId of group.memberIds) {
        targetIdSet.add(mId.toString());
      }
    }
  }

  if (payload.recipientIds && Array.isArray(payload.recipientIds)) {
    for (const rId of payload.recipientIds) {
      if (rId) targetIdSet.add(rId);
    }
  }

  if (payload.targetTier) {
    const range = TIER_POINTS_RANGE[payload.targetTier];
    if (range) {
      const tierFilter = buildActiveCustomerPointsQuery(range.min, range.max);
      const tierCustomers = await User.find(tierFilter).select('_id').lean();
      for (const c of tierCustomers) {
        targetIdSet.add(c._id.toString());
      }
    }
  }

  if (payload.minPoints !== undefined || payload.maxPoints !== undefined) {
    const rangeFilter = buildActiveCustomerPointsQuery(payload.minPoints, payload.maxPoints);
    const rangeCustomers = await User.find(rangeFilter).select('_id').lean();
    for (const c of rangeCustomers) {
      targetIdSet.add(c._id.toString());
    }
  }

  if (excludeUserId) {
    targetIdSet.delete(excludeUserId);
  }

  return Array.from(targetIdSet);
}

// ── 6. Send Broadcast Message ───────────────────────────────────────────────
export async function sendBroadcastMessage(
  callerId: string,
  payload: AudienceTargetFilter & {
    title: string;
    content: string;
    channel?: 'NOTIFICATION' | 'MESSAGE' | 'BOTH';
    scheduledAt?: string | Date;
    actionType?: 'CHAT_SUPPORT' | 'PROMO_CODE' | 'INFO_NOTICE' | 'CLAIM_OFFER';
    promoCode?: string;
  },
) {
  const callerUser = await User.findById(callerId)
    .select('_id role username displayName avatarKey')
    .lean();
  if (!callerUser) {
    throw ApiError.unauthorized('User not found');
  }

  const callerObjectId = new Types.ObjectId(callerId);

  // 1. Resolve Target Recipient IDs using shared audience resolver
  const recipientIds = await resolveTargetCustomerIds(payload, callerId);
  if (recipientIds.length === 0) {
    throw ApiError.badRequest('No recipients found for this broadcast');
  }

  // Check if this broadcast is scheduled for future delivery
  const isScheduled =
    payload.scheduledAt &&
    new Date(payload.scheduledAt).getTime() > Date.now() + 30_000;

  if (isScheduled) {
    const scheduledDate = new Date(payload.scheduledAt!);
    const broadcastDoc = await Broadcast.create({
      createdBy: callerObjectId,
      title: payload.title,
      content: payload.content,
      recipientCount: recipientIds.length,
      targetFilters: {
        customerIds:
          payload.isAllCustomers || payload.targetTier || payload.groupId
            ? undefined
            : recipientIds.map((id) => new Types.ObjectId(id)),
      },
      targetTier: payload.targetTier,
      targetGroupId: payload.groupId ? new Types.ObjectId(payload.groupId) : undefined,
      channel: payload.channel || 'NOTIFICATION',
      status: BroadcastStatus.SCHEDULED,
      scheduledAt: scheduledDate,
      actionType: payload.actionType || 'CHAT_SUPPORT',
      promoCode: payload.promoCode?.trim() || undefined,
      expiresAt: messageExpiresAt(scheduledDate),
    });

    return {
      broadcast: broadcastDoc,
      status: 'SCHEDULED',
      scheduledAt: scheduledDate,
      deliveredCount: 0,
      totalTargeted: recipientIds.length,
    };
  }

  // For large audiences (> 50 recipients), acknowledge immediately and dispatch in background chunks
  if (recipientIds.length > ASYNC_DISPATCH_THRESHOLD) {
    const broadcastDoc = await Broadcast.create({
      createdBy: callerObjectId,
      title: payload.title,
      content: payload.content,
      recipientCount: recipientIds.length,
      targetFilters: {
        customerIds:
          payload.isAllCustomers || payload.targetTier || payload.groupId
            ? undefined
            : recipientIds.map((id) => new Types.ObjectId(id)),
      },
      targetTier: payload.targetTier,
      targetGroupId: payload.groupId ? new Types.ObjectId(payload.groupId) : undefined,
      channel: payload.channel || 'NOTIFICATION',
      status: BroadcastStatus.SENDING,
      sentAt: new Date(),
      actionType: payload.actionType || 'CHAT_SUPPORT',
      promoCode: payload.promoCode?.trim() || undefined,
      expiresAt: messageExpiresAt(),
    });

    setImmediate(() => {
      void dispatchBroadcastToRecipients(broadcastDoc, recipientIds, callerUser, payload)
        .then(async () => {
          await Broadcast.findByIdAndUpdate(broadcastDoc._id, {
            status: BroadcastStatus.SENT,
            sentAt: new Date(),
          });
        })
        .catch(async (err) => {
          console.error('[Broadcast] Background dispatch failed:', err?.message);
          await Broadcast.findByIdAndUpdate(broadcastDoc._id, {
            status: BroadcastStatus.FAILED,
          }).catch(() => {});
        });
    });

    return {
      broadcast: broadcastDoc,
      status: 'SENDING',
      deliveredCount: recipientIds.length,
      totalTargeted: recipientIds.length,
    };
  }

  // Immediate Send for small audiences (<= 50 recipients)
  const broadcastDoc = await Broadcast.create({
    createdBy: callerObjectId,
    title: payload.title,
    content: payload.content,
    recipientCount: recipientIds.length,
    targetFilters: {
      customerIds:
        payload.isAllCustomers || payload.targetTier || payload.groupId
          ? undefined
          : recipientIds.map((id) => new Types.ObjectId(id)),
    },
    targetTier: payload.targetTier,
    targetGroupId: payload.groupId ? new Types.ObjectId(payload.groupId) : undefined,
    channel: payload.channel || 'NOTIFICATION',
    status: BroadcastStatus.SENT,
    sentAt: new Date(),
    actionType: payload.actionType || 'CHAT_SUPPORT',
    promoCode: payload.promoCode?.trim() || undefined,
    expiresAt: messageExpiresAt(),
  });

  const deliveredCount = await dispatchBroadcastToRecipients(
    broadcastDoc,
    recipientIds,
    callerUser,
    payload,
  );

  return {
    broadcast: broadcastDoc,
    status: 'SENT',
    deliveredCount,
    totalTargeted: recipientIds.length,
  };
}

// ── 7. Core Dispatcher: Chunked Bulk DB Writes, Targeted Sockets & Batched Push ──
export async function dispatchBroadcastToRecipients(
  broadcastDoc: any,
  recipientIds: string[],
  callerUser: any,
  payload: {
    title: string;
    content: string;
    actionType?: 'CHAT_SUPPORT' | 'PROMO_CODE' | 'INFO_NOTICE' | 'CLAIM_OFFER';
    promoCode?: string;
    targetTier?: string;
    channel?: 'NOTIFICATION' | 'MESSAGE' | 'BOTH';
  },
): Promise<number> {
  const callerObjectId = new Types.ObjectId(callerUser._id.toString());
  const callerId = callerObjectId.toString();
  const broadcastIdStr = broadcastDoc._id.toString();
  let deliveredCount = 0;

  let io: any = null;
  try {
    io = getSocketIO();
  } catch {
    // Socket.IO optional if running in script/test mode
  }

  const channel: 'NOTIFICATION' | 'MESSAGE' | 'BOTH' =
    payload.channel || broadcastDoc.channel || 'NOTIFICATION';
  const shouldSendMessage = channel === 'MESSAGE' || channel === 'BOTH';
  const shouldSendNotification = channel === 'NOTIFICATION' || channel === 'BOTH';
  const expiresAt = messageExpiresAt();

  // Process recipients in bounded chunks of BROADCAST_BATCH_SIZE (200)
  for (let offset = 0; offset < recipientIds.length; offset += BROADCAST_BATCH_SIZE) {
    const chunkIds = recipientIds.slice(offset, offset + BROADCAST_BATCH_SIZE);
    const chunkObjectIds = chunkIds
      .filter((id) => Types.ObjectId.isValid(id))
      .map((id) => new Types.ObjectId(id));

    if (chunkObjectIds.length === 0) continue;

    try {
      // 1. Fetch all users in this chunk in ONE lean query (including push devices)
      const chunkUsers = await User.find({ _id: { $in: chunkObjectIds } })
        .select('_id role displayName username devices')
        .lean();

      if (chunkUsers.length === 0) continue;

      const customerUsers = chunkUsers.filter((u) => u.role === Role.CUSTOMER);
      const staffUsers = chunkUsers.filter((u) => u.role !== Role.CUSTOMER);

      // Map userId -> conversation record (only populated if shouldSendMessage)
      const userConvMap = new Map<string, { _id: Types.ObjectId; unreadByCustomer: number; unreadByAdmin: number }>();
      // Map userId -> created message _id
      const userMsgIdMap = new Map<string, string>();

      // ── CHANNEL A: BULK CHAT MESSAGES (Only if channel === 'MESSAGE' or 'BOTH') ──
      if (shouldSendMessage) {
        // A1. Resolve or bulk-create CUSTOMER_SUPPORT conversations in bulk
        if (customerUsers.length > 0) {
          const customerObjIds = customerUsers.map((u) => u._id as Types.ObjectId);
          const existingCustomerConvs = await Conversation.find({
            type: ConversationType.CUSTOMER_SUPPORT,
            customerId: { $in: customerObjIds },
          })
            .select('_id customerId unreadByCustomer unreadByAdmin')
            .lean();

          for (const conv of existingCustomerConvs) {
            if (conv.customerId) {
              userConvMap.set(conv.customerId.toString(), {
                _id: conv._id as Types.ObjectId,
                unreadByCustomer: conv.unreadByCustomer || 0,
                unreadByAdmin: conv.unreadByAdmin || 0,
              });
            }
          }

          const missingCustomerConvs = customerUsers
            .filter((u) => !userConvMap.has(u._id.toString()))
            .map((u) => ({
              _id: new Types.ObjectId(),
              type: ConversationType.CUSTOMER_SUPPORT,
              customerId: u._id as Types.ObjectId,
              assignedAdminId: callerObjectId,
              status: ConversationStatus.OPEN,
              unreadByAdmin: 0,
              unreadByCustomer: 0,
            }));

          if (missingCustomerConvs.length > 0) {
            await Conversation.insertMany(missingCustomerConvs, { ordered: false }).catch(() => {});
            for (const created of missingCustomerConvs) {
              userConvMap.set(created.customerId.toString(), {
                _id: created._id,
                unreadByCustomer: 0,
                unreadByAdmin: 0,
              });
            }
          }
        }

        // A2. Resolve or create ADMIN_INTERNAL conversations for any staff recipients
        for (const staffUser of staffUsers) {
          const staffObjId = staffUser._id as Types.ObjectId;
          let conv = await Conversation.findOne({
            type: ConversationType.ADMIN_INTERNAL,
            participantIds: { $all: [callerObjectId, staffObjId] },
          })
            .select('_id unreadByCustomer unreadByAdmin')
            .lean();

          if (!conv) {
            const created = await Conversation.create({
              type: ConversationType.ADMIN_INTERNAL,
              participantIds: [callerObjectId, staffObjId],
              status: ConversationStatus.OPEN,
              unreadByAdmin: 0,
              unreadByCustomer: 0,
            });
            conv = {
              _id: created._id as Types.ObjectId,
              unreadByCustomer: 0,
              unreadByAdmin: 0,
            } as any;
          }

          if (conv) {
            userConvMap.set(staffObjId.toString(), {
              _id: conv._id as Types.ObjectId,
              unreadByCustomer: conv.unreadByCustomer || 0,
              unreadByAdmin: conv.unreadByAdmin || 0,
            });
          }
        }

        // A3. Bulk insert Message documents & prepare Conversation.bulkWrite operations
        const nowDate = new Date();
        const messageDocs: any[] = [];
        const convBulkOps: any[] = [];
        const realtimeQueue: Array<{
          rId: string;
          convId: string;
          socketMsg: RealtimeMessagePayload;
          updatedConv: ConversationUpdatedPayload;
        }> = [];

        for (const recipientUser of chunkUsers) {
          const rId = recipientUser._id.toString();
          const convInfo = userConvMap.get(rId);
          if (!convInfo) continue;

          const msgId = new Types.ObjectId();
          const idempotencyKey = `bc_${broadcastIdStr}_${convInfo._id.toString()}`;
          const isRecipientCustomer = recipientUser.role === Role.CUSTOMER;

          userMsgIdMap.set(rId, msgId.toString());

          messageDocs.push({
            _id: msgId,
            conversationId: convInfo._id,
            senderId: callerObjectId,
            senderRole: callerUser.role,
            content: payload.content,
            type: MessageType.TEXT,
            broadcastId: broadcastDoc._id,
            idempotencyKey,
            expiresAt,
            createdAt: nowDate,
            updatedAt: nowDate,
          });

          const nextUnreadByCustomer = isRecipientCustomer
            ? convInfo.unreadByCustomer + 1
            : convInfo.unreadByCustomer;
          const nextUnreadByAdmin = !isRecipientCustomer
            ? convInfo.unreadByAdmin + 1
            : convInfo.unreadByAdmin;

          convBulkOps.push({
            updateOne: {
              filter: { _id: convInfo._id },
              update: {
                $set: {
                  lastMessageId: msgId,
                  lastMessage: payload.content,
                  lastMessageAt: nowDate,
                  status: ConversationStatus.OPEN,
                  updatedAt: nowDate,
                },
                $inc: isRecipientCustomer
                  ? { unreadByCustomer: 1 }
                  : { unreadByAdmin: 1 },
              },
            },
          });

          realtimeQueue.push({
            rId,
            convId: convInfo._id.toString(),
            socketMsg: {
              id: msgId.toString(),
              conversationId: convInfo._id.toString(),
              senderId: callerId,
              senderRole: callerUser.role,
              senderName: callerUser.displayName || callerUser.username,
              senderUsername: callerUser.username,
              senderAvatarKey: callerUser.avatarKey,
              type: MessageType.TEXT,
              content: payload.content,
              mediaAssets: [],
              idempotencyKey,
              createdAt: nowDate.toISOString(),
            },
            updatedConv: {
              conversationId: convInfo._id.toString(),
              lastMessage: payload.content,
              lastMessageAt: nowDate.toISOString(),
              unreadByAdmin: nextUnreadByAdmin,
              unreadByCustomer: nextUnreadByCustomer,
            },
          });
        }

        if (messageDocs.length > 0) {
          await Message.insertMany(messageDocs, { ordered: false }).catch(() => {});
        }
        if (convBulkOps.length > 0) {
          await Conversation.bulkWrite(convBulkOps, { ordered: false }).catch(() => {});
        }

        // A4. Emit real-time events ONLY to the targeted recipient & conversation room
        // (Do NOT emit N times to 'admins' or callerId — admins receive a single broadcast:sent summary at the end)
        if (io) {
          for (const item of realtimeQueue) {
            try {
              const convRoom = `conv:${item.convId}`;
              io.to(convRoom).emit('message:new', item.socketMsg);
              io.to(`user:${item.rId}`).emit('message:new', item.socketMsg);
              io.to(convRoom).emit('conversation:updated', item.updatedConv);
              io.to(`user:${item.rId}`).emit('conversation:updated', item.updatedConv);
            } catch {
              // Non-blocking socket emit
            }
          }
        }
      }

      // ── CHANNEL B: BULK NOTIFICATION HUB (Only if channel === 'NOTIFICATION' or 'BOTH') ──
      if (shouldSendNotification) {
        const notifDocs = chunkUsers.map((u) => {
          const rId = u._id.toString();
          const convId = userConvMap.get(rId)?._id?.toString();
          return {
            userId: u._id as Types.ObjectId,
            type: NotificationType.BROADCAST,
            title: payload.title,
            body: payload.content,
            isRead: false,
            data: {
              broadcastId: broadcastIdStr,
              conversationId: convId,
              actionType: payload.actionType || 'CHAT_SUPPORT',
              promoCode: payload.promoCode,
              targetTier: payload.targetTier,
              channel,
            },
            expiresAt,
          };
        });

        if (notifDocs.length > 0) {
          // Persist notifications in bulk (equivalent to Notification.create per recipient)
          await Notification.insertMany(notifDocs, { ordered: false }).catch((notifErr: any) => {
            console.warn('[Broadcast] Bulk notification insert warning:', notifErr?.message);
          });
        }

        if (io) {
          for (const u of chunkUsers) {
            const rId = u._id.toString();
            const convId = userConvMap.get(rId)?._id?.toString();
            io.to(`user:${rId}`).emit('notification:new', {
              title: payload.title,
              body: payload.content,
              broadcastId: broadcastIdStr,
              conversationId: convId,
              actionType: payload.actionType || 'CHAT_SUPPORT',
              promoCode: payload.promoCode,
              channel,
            });
          }
        }
      }

      // ── BATCHED PUSH NOTIFICATIONS (Zero extra DB queries; chunked by 100 in sendPushNotifications) ──
      const batchPushPayloads: PushNotificationPayload[] = [];
      const pushTitle = payload.title || callerUser.displayName || 'Special Offer / Announcement';

      for (const u of chunkUsers) {
        const rId = u._id.toString();
        const convId = userConvMap.get(rId)?._id?.toString();
        const msgId = userMsgIdMap.get(rId);

        const userPushMsgs = extractUserPushPayloads(u, pushTitle, payload.content, {
          conversationId: convId,
          messageId: msgId,
          broadcastId: broadcastIdStr,
          actionType: payload.actionType || 'CHAT_SUPPORT',
          promoCode: payload.promoCode,
          type: 'BROADCAST',
          channel,
        });
        batchPushPayloads.push(...userPushMsgs);
      }

      if (batchPushPayloads.length > 0) {
        void sendPushNotifications(batchPushPayloads).catch(() => {});
      }

      deliveredCount += chunkUsers.length;
    } catch (chunkErr: any) {
      console.warn(`[Broadcast] Failed batch at offset ${offset}:`, chunkErr?.message);
    }

    // Yield event loop between chunks if more chunks remain
    if (offset + BROADCAST_BATCH_SIZE < recipientIds.length) {
      await new Promise((resolve) => setTimeout(resolve, BATCH_YIELD_MS));
    }
  }

  // Emit a SINGLE summary event to 'admins' once the broadcast finishes
  try {
    if (!io) {
      try {
        io = getSocketIO();
      } catch {}
    }
    if (io) {
      io.to('admins').emit('broadcast:sent', {
        broadcast: broadcastDoc,
        deliveredCount,
      });
    }
  } catch (err: any) {
    console.warn('[Broadcast] broadcast:sent socket emit failed:', err?.message);
  }

  return deliveredCount;
}

// ── 8. Background Worker: Dispatches Due Scheduled Broadcasts ─────────────────
export async function dispatchDueScheduledBroadcasts() {
  const now = new Date();

  // Atomically claim one SCHEDULED broadcast at a time (Compare-And-Swap lock prevents duplicate sends across concurrent ticks/workers)
  while (true) {
    const bc = await Broadcast.findOneAndUpdate(
      {
        status: BroadcastStatus.SCHEDULED,
        scheduledAt: { $lte: now },
      },
      {
        $set: { status: BroadcastStatus.SENDING },
      },
      { returnDocument: 'after', sort: { scheduledAt: 1 } },
    );

    if (!bc) break;

    try {
      const callerUser = await User.findById(bc.createdBy)
        .select('_id role username displayName avatarKey')
        .lean();
      if (!callerUser) {
        await Broadcast.findByIdAndUpdate(bc._id, { $set: { status: BroadcastStatus.FAILED } });
        continue;
      }

      let recipientIds: string[] = [];
      if (bc.targetFilters?.customerIds && bc.targetFilters.customerIds.length > 0) {
        recipientIds = bc.targetFilters.customerIds.map((id: any) => id.toString());
      } else if (bc.targetGroupId) {
        const group = await BroadcastGroup.findById(bc.targetGroupId).lean();
        if (group?.isAllCustomers) {
          const allCusts = await User.find({
            role: Role.CUSTOMER,
            accountStatus: AccountStatus.ACTIVE,
          })
            .select('_id')
            .lean();
          recipientIds = allCusts.map((c) => c._id.toString());
        } else if (group?.memberIds?.length) {
          recipientIds = group.memberIds.map((id: any) => id.toString());
        }
      } else if (bc.targetTier) {
        const range = TIER_POINTS_RANGE[bc.targetTier];
        const tierFilter: Record<string, any> = {
          role: Role.CUSTOMER,
          accountStatus: AccountStatus.ACTIVE,
        };
        if (range) {
          if (range.min === 0 && typeof range.max === 'number') {
            tierFilter.$or = [
              { customerPoints: { $gte: 0, $lte: range.max } },
              { customerPoints: { $exists: false } },
              { customerPoints: null },
            ];
          } else {
            tierFilter.customerPoints = { $gte: range.min };
            if (typeof range.max === 'number') {
              tierFilter.customerPoints.$lte = range.max;
            }
          }
        }
        const tierCusts = await User.find(tierFilter).select('_id').lean();
        recipientIds = tierCusts.map((c) => c._id.toString());
      } else {
        const allCusts = await User.find({
          role: Role.CUSTOMER,
          accountStatus: AccountStatus.ACTIVE,
        })
          .select('_id')
          .lean();
        recipientIds = allCusts.map((c) => c._id.toString());
      }

      await dispatchBroadcastToRecipients(bc, recipientIds, callerUser, {
        title: bc.title,
        content: bc.content,
        actionType: bc.actionType,
        promoCode: bc.promoCode,
        targetTier: bc.targetTier,
        channel: bc.channel || 'NOTIFICATION',
      });

      await Broadcast.findByIdAndUpdate(bc._id, {
        $set: { status: BroadcastStatus.SENT, sentAt: new Date() },
      });
      console.log(`[ScheduledBroadcast] Dispatched scheduled broadcast "${bc.title}" to ${recipientIds.length} recipients`);
    } catch (e: any) {
      console.error(`[ScheduledBroadcast] Failed to dispatch broadcast ${bc._id}:`, e?.message);
      await Broadcast.findByIdAndUpdate(bc._id, {
        $set: { status: BroadcastStatus.FAILED },
      }).catch(() => {});
    }
  }
}
