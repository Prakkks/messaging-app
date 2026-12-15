/**
 * conversation.service.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Complete business logic for 1-on-1 conversations, messaging, reverse pagination,
 * idempotency, real-time Socket.IO broadcasts, and background push notifications.
 */

import { Types } from 'mongoose';
import { Conversation, type IConversation } from '../../models/Conversation.model.js';
import { Message, type IMessage } from '../../models/Message.model.js';
import { MediaAsset } from '../../models/MediaAsset.model.js';
import { User } from '../../models/User.model.js';
import { getCompanySettings } from '../app/app.service.js';
import { ConversationType, ConversationStatus, Role, MessageType, AccountStatus } from '../../models/types/enums.js';
import { messageExpiresAt } from '../../models/types/common.js';
import { ApiError } from '../../utils/ApiError.js';
import { getSocketIO, isUserInConversationRoom } from '../../realtime/socket.server.js';
import { presenceManager } from '../../realtime/presence.manager.js';
import { notifyUserDevices } from '../../services/push.service.js';
import type {
  ListConversationsQuery,
  ListMessagesQuery,
  SendMessageInput,
} from './conversation.schemas.js';
import type { RealtimeMessagePayload } from '../../realtime/socket.types.js';

function formatMessageRecord(m: any) {
  const senderIdStr = extractRefId(m.senderId);
  const senderUsername = m.senderId?.username || '';
  const senderDisplayName = m.senderId?.displayName || m.senderId?.username || 'User';
  const senderAvatarKey = m.senderId?.avatarKey;

  const mediaAssets = (m.mediaAssetIds || []).map((a: any) => {
    if (!a || typeof a !== 'object') {
      return { id: extractRefId(a), type: 'FILE', mimeType: 'application/octet-stream', sizeBytes: 0, url: '' };
    }
    return {
      id: extractRefId(a),
      type: a.type,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      originalName: a.originalName,
      url: a.storageKey ? `/uploads/media/${a.storageKey}` : (a.url || ''),
    };
  });

  let replyTo = undefined;
  const replyToIdStr = extractRefId(m.replyToMessageId);
  if (m.replyToMessageId) {
    if (typeof m.replyToMessageId === 'object' && m.replyToMessageId !== null && replyToIdStr) {
      const repSender = m.replyToMessageId.senderId;
      const repSenderName = typeof repSender === 'object' && repSender !== null
        ? (repSender.displayName || repSender.username || 'User')
        : 'User';
      replyTo = {
        id: replyToIdStr,
        senderName: repSenderName,
        content: m.replyToMessageId.content || '',
        type: m.replyToMessageId.type || 'TEXT',
      };
    } else if (replyToIdStr) {
      replyTo = {
        id: replyToIdStr,
        senderName: 'User',
        content: '',
        type: 'TEXT',
      };
    }
  }

  return {
    id: extractRefId(m),
    conversationId: extractRefId(m.conversationId),
    senderId: typeof m.senderId === 'object' && m.senderId !== null
      ? {
          _id: senderIdStr,
          id: senderIdStr,
          displayName: senderDisplayName,
          username: senderUsername,
          avatarKey: senderAvatarKey,
          role: m.senderRole,
        }
      : senderIdStr,
    senderRole: m.senderRole,
    senderName: senderDisplayName,
    senderUsername,
    senderAvatarKey,
    type: m.type,
    content: m.isDeleted ? 'This message was deleted' : (m.content || ''),
    mediaAssets: m.isDeleted ? [] : mediaAssets,
    idempotencyKey: m.idempotencyKey,
    createdAt: m.createdAt instanceof Date ? m.createdAt.toISOString() : String(m.createdAt),
    isDelivered: Boolean(m.isDelivered || m.deliveredAt || m.isRead || m.readAt),
    deliveredAt: m.deliveredAt
      ? m.deliveredAt instanceof Date
        ? m.deliveredAt.toISOString()
        : String(m.deliveredAt)
      : undefined,
    isRead: Boolean(m.isRead || m.readAt),
    readAt: m.readAt ? (m.readAt instanceof Date ? m.readAt.toISOString() : String(m.readAt)) : undefined,
    isDeleted: Boolean(m.isDeleted),
    deletedAt: m.deletedAt
      ? m.deletedAt instanceof Date
        ? m.deletedAt.toISOString()
        : String(m.deletedAt)
      : undefined,
    replyToMessageId: replyToIdStr || undefined,
    replyTo,
  };
}

/**
 * Normalized ID extractor for Mongoose references (works across ObjectIds,
 * populated documents, .lean() objects, and toJSONPlugin output where _id -> id).
 */
export function extractRefId(ref: any): string {
  if (!ref) return '';
  if (typeof ref === 'string') return ref;
  if (typeof ref === 'object') {
    if (typeof ref.id === 'string' && ref.id) return ref.id;
    if (ref._id) return ref._id.toString();
  }
  const str = String(ref);
  return str === '[object Object]' ? '' : str;
}

/**
 * Single source of truth for conversation population across all queries.
 */
function populateConversationDetails<T>(query: any): T {
  return query
    .populate('customerId', '_id displayName username avatarKey role customerId accountStatus customerPoints')
    .populate('assignedAdminId', '_id displayName username avatarKey role')
    .populate('participantIds', '_id displayName username avatarKey role')
    .populate('pins.messageId', '_id content type senderId mediaAssetIds createdAt')
    .populate('lastMessageId')
    .lean();
}

export function formatConversationRecord(conv: any, callerRole?: Role): any {
  if (!conv) return conv;
  const json = typeof conv.toJSON === 'function' ? conv.toJSON() : conv;
  const customerObj = json.customerId && typeof json.customerId === 'object' ? json.customerId : null;
  const lastMsgObj = json.lastMessageId && typeof json.lastMessageId === 'object' ? json.lastMessageId : null;

  const lastMessageContent = lastMsgObj?.content || json.lastMessage || '';
  const lastMessageSenderId = lastMsgObj ? extractRefId(lastMsgObj.senderId) : undefined;
  const lastMessageSenderRole = lastMsgObj?.senderRole;
  const lastMessageIsDelivered = Boolean(
    lastMsgObj?.isDelivered || lastMsgObj?.deliveredAt || lastMsgObj?.isRead || lastMsgObj?.readAt
  );
  const lastMessageDeliveredAt = lastMsgObj?.deliveredAt
    ? lastMsgObj.deliveredAt instanceof Date
      ? lastMsgObj.deliveredAt.toISOString()
      : String(lastMsgObj.deliveredAt)
    : undefined;
  const lastMessageIsRead = Boolean(lastMsgObj?.isRead || lastMsgObj?.readAt);
  const lastMessageReadAt = lastMsgObj?.readAt
    ? lastMsgObj.readAt instanceof Date
      ? lastMsgObj.readAt.toISOString()
      : String(lastMsgObj.readAt)
    : undefined;

  const pins = Array.isArray(json.pins)
    ? json.pins
        .map((p: any) => {
          const msgObj = p.messageId && typeof p.messageId === 'object' ? p.messageId : null;
          const messageId = extractRefId(p.messageId);
          if (!messageId) return null;

          const rawType = msgObj?.type || 'TEXT';
          const fallbackContent =
            rawType === 'IMAGE'
              ? '📷 Photo'
              : rawType === 'VIDEO'
              ? '🎥 Video'
              : rawType === 'VOICE'
              ? '🎙️ Voice note'
              : 'Attached media';

          return {
            messageId,
            pinnedBy: extractRefId(p.pinnedBy),
            pinnedAt: p.pinnedAt,
            content: msgObj?.content || fallbackContent,
            type: rawType,
          };
        })
        .filter(Boolean)
    : [];

  const participants = Array.isArray(json.participantIds)
    ? json.participantIds.map((p: any) => {
        if (!p || typeof p !== 'object') return { id: extractRefId(p) };
        return {
          id: extractRefId(p),
          displayName: p.displayName || p.username || 'Admin Staff',
          username: p.username || '',
          avatarKey: p.avatarKey,
          role: p.role,
        };
      })
    : [];

  const isCustomerCaller = callerRole === Role.CUSTOMER;
  const points = isCustomerCaller ? undefined : (customerObj?.customerPoints ?? json.customerId?.customerPoints ?? 0);

  const formattedCustomer = customerObj ? {
    id: extractRefId(customerObj),
    displayName: customerObj.displayName || '',
    username: customerObj.username || '',
    avatarKey: customerObj.avatarKey || '',
    role: customerObj.role || 'CUSTOMER',
    customerId: customerObj.customerId || '',
    customerPoints: points,
  } : undefined;

  let safeCustomerId = customerObj || json.customerId;
  if (isCustomerCaller && safeCustomerId && typeof safeCustomerId === 'object') {
    safeCustomerId = { ...safeCustomerId, customerPoints: undefined, pointsHistory: undefined };
  }

  return {
    ...json,
    id: extractRefId(json),
    customerId: safeCustomerId,
    customer: formattedCustomer,
    participants,
    lastMessage: lastMessageContent,
    lastMessageSenderId,
    lastMessageSenderRole,
    lastMessageIsDelivered,
    lastMessageDeliveredAt,
    lastMessageIsRead,
    lastMessageReadAt,
    customerReadAt: json.customerReadAt,
    adminReadAt: json.adminReadAt,
    pins,
  };
}

// ── 1. Get or Create 1-on-1 Customer Support Conversation ────────────────────
export async function getOrCreateSupportConversation(customerId: string): Promise<IConversation> {
  let customer = null;
  if (Types.ObjectId.isValid(customerId)) {
    customer = await User.findById(customerId).select('_id').lean();
  }
  if (!customer) {
    customer = await User.findOne({
      $or: [
        { customerId },
        { username: customerId },
      ],
    })
      .select('_id')
      .lean();
  }
  if (!customer) {
    throw ApiError.notFound('Customer not found');
  }

  const customerObjId = customer._id as Types.ObjectId;

  // Atomically find or create the single support conversation (handles concurrent first-login requests safely)
  let conv = await populateConversationDetails<Promise<IConversation | null>>(
    Conversation.findOne({
      customerId: customerObjId,
      type: ConversationType.CUSTOMER_SUPPORT,
    }),
  );

  if (!conv) {
    try {
      const upserted = await Conversation.findOneAndReplace(
        {
          customerId: customerObjId,
          type: ConversationType.CUSTOMER_SUPPORT,
        },
        {
          $setOnInsert: {
            type: ConversationType.CUSTOMER_SUPPORT,
            customerId: customerObjId,
            status: ConversationStatus.OPEN,
            unreadByAdmin: 0,
            unreadByCustomer: 0,
          },
        },
        { returnDocument: 'after', upsert: true },
      );

      conv = await populateConversationDetails<Promise<IConversation | null>>(
        Conversation.findById(upserted._id),
      );
    } catch (err: any) {
      // If a concurrent request won the unique index creation race, fetch the winner's document
      if (err?.code === 11000) {
        conv = await populateConversationDetails<Promise<IConversation | null>>(
          Conversation.findOne({
            customerId: customerObjId,
            type: ConversationType.CUSTOMER_SUPPORT,
          }),
        );
      } else {
        throw err;
      }
    }
  }

  return formatConversationRecord(conv!);
}

// Per-pair in-flight lock to prevent duplicate ADMIN_INTERNAL conversation creation under concurrent requests
const internalConvLocks = new Map<string, Promise<IConversation>>();

// ── 2. Get or Create Conversation With Specific Target User ───────────────────
export async function getConversationWithUser(
  callerId: string,
  callerRole: Role,
  targetUserId: string,
): Promise<IConversation> {
  let targetUser = null;
  if (Types.ObjectId.isValid(targetUserId)) {
    targetUser = await User.findById(targetUserId).select('_id role').lean();
  }
  if (!targetUser) {
    targetUser = await User.findOne({
      $or: [
        { customerId: targetUserId },
        { username: targetUserId },
      ],
    })
      .select('_id role')
      .lean();
  }
  if (!targetUser) {
    throw ApiError.notFound('Target user not found');
  }

  const targetObjId = (targetUser._id as Types.ObjectId).toString();

  // If target is a customer, return their single support conversation
  if (targetUser.role === Role.CUSTOMER) {
    return getOrCreateSupportConversation(targetObjId);
  }

  // If caller is customer and target is admin, return customer's own support thread
  if (callerRole === Role.CUSTOMER) {
    return getOrCreateSupportConversation(callerId);
  }

  // If both are admins/superadmins, find or create ADMIN_INTERNAL conversation atomically per pair
  const sortedIds = [callerId, targetObjId].sort((a, b) => a.localeCompare(b));
  const pairKey = `${sortedIds[0]}:${sortedIds[1]}`;
  const p1 = new Types.ObjectId(sortedIds[0]);
  const p2 = new Types.ObjectId(sortedIds[1]);

  let inFlight = internalConvLocks.get(pairKey);
  if (!inFlight) {
    inFlight = (async () => {
      try {
        let found = await populateConversationDetails<Promise<IConversation | null>>(
          Conversation.findOne({
            type: ConversationType.ADMIN_INTERNAL,
            participantIds: { $all: [p1, p2], $size: 2 },
          }).sort({ createdAt: 1 }),
        );

        if (!found) {
          const created = await Conversation.create({
            type: ConversationType.ADMIN_INTERNAL,
            participantIds: [p1, p2],
            status: ConversationStatus.OPEN,
            unreadByAdmin: 0,
            unreadByCustomer: 0,
          });

          found = await populateConversationDetails<Promise<IConversation | null>>(
            Conversation.findById(created._id),
          );
        }
        return found!;
      } finally {
        internalConvLocks.delete(pairKey);
      }
    })();
    internalConvLocks.set(pairKey, inFlight);
  }

  const conv = await inFlight;
  return formatConversationRecord(conv, callerRole);
}

// ── 3. Get Conversation By ID (With RBAC & Read Reset) ───────────────────────
export async function getConversationById(
  conversationId: string,
  callerId: string,
  callerRole: Role,
): Promise<IConversation> {
  // Synchronize read receipts and unread counters when opening the conversation
  await markConversationRead(conversationId, callerId, callerRole);

  const conv = await populateConversationDetails<Promise<IConversation | null>>(
    Conversation.findById(conversationId),
  );

  if (!conv) {
    throw ApiError.notFound('Conversation not found');
  }

  return formatConversationRecord(conv, callerRole);
}

// ── 4. List Conversations (Inbox for Admin, Single thread for Customer) ───────
export async function listConversations(
  callerId: string,
  callerRole: Role,
  query: ListConversationsQuery,
): Promise<{
  conversations: IConversation[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  // If customer, return their single active support conversation
  if (callerRole === Role.CUSTOMER) {
    const single = await getOrCreateSupportConversation(callerId);
    return {
      conversations: [formatConversationRecord(single, callerRole)],
      total: 1,
      page: 1,
      limit: 1,
      totalPages: 1,
    };
  }

  const pageNum = Math.max(1, Number(query.page) || 1);
  const limitNum = Math.max(1, Math.min(50, Number(query.limit) || 10));
  const skip = (pageNum - 1) * limitNum;

  const callerObjId = new Types.ObjectId(callerId);
  const filter: Record<string, any> = {
    $or: [
      { type: { $ne: ConversationType.ADMIN_INTERNAL } },
      { type: ConversationType.ADMIN_INTERNAL, participantIds: callerObjId },
    ],
  };

  if (query.status) {
    filter.status = query.status;
  }

  const [total, conversations] = await Promise.all([
    Conversation.countDocuments(filter),
    Conversation.find(filter)
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .populate('customerId', '_id displayName username avatarKey role customerId accountStatus customerPoints')
      .populate('assignedAdminId', '_id displayName username avatarKey role')
      .populate('participantIds', '_id displayName username avatarKey role')
      .populate('lastMessageId', '_id content type senderId senderRole isDelivered deliveredAt isRead readAt createdAt')
      .lean(),
  ]);

  return {
    conversations: conversations.map((c) => formatConversationRecord(c, callerRole)),
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum) || 1,
  };
}

// ── 5. List Messages (Reverse Pagination / History Cursor) ────────────────────
export async function listMessages(
  conversationId: string,
  callerId: string,
  callerRole: Role,
  query: ListMessagesQuery,
): Promise<{
  messages: any[];
  hasMoreEarlier: boolean;
  total: number;
}> {
  // Verify user has access to conversation
  const conv = await Conversation.findById(conversationId);
  if (!conv) {
    throw ApiError.notFound('Conversation not found');
  }

  if (callerRole === Role.CUSTOMER) {
    if (conv.customerId?.toString() !== callerId) {
      throw ApiError.forbidden('You do not have access to this conversation');
    }
  }

  const limitNum = Math.max(1, Math.min(50, Number(query.limit) || 20));
  const filter: Record<string, any> = {
    conversationId: new Types.ObjectId(conversationId),
  };

  const beforeCursor = query.before || (query as any).beforeCreatedAt;

  // When a user opens a conversation and fetches the latest message batch,
  // automatically mark incoming messages in this thread as Seen (isRead = true, isDelivered = true)
  // and broadcast read receipts immediately without requiring a reply.
  if (!beforeCursor && (!query.page || Number(query.page) <= 1)) {
    await markConversationRead(conversationId, callerId, callerRole);
  }

  if (beforeCursor) {
    // Cursor pagination: messages older than the 'before' timestamp
    filter.createdAt = { $lt: new Date(beforeCursor) };
  } else if (query.page && Number(query.page) > 1) {
    // Page-based skip
    const pageNum = Number(query.page);
    const skip = (pageNum - 1) * limitNum;
    const [pageMessages, totalCount] = await Promise.all([
      Message.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .populate('senderId', '_id displayName username avatarKey role')
        .populate('mediaAssetIds', '_id type mimeType sizeBytes originalName storageKey')
        .populate({
          path: 'replyToMessageId',
          select: '_id senderId senderRole content type createdAt',
          populate: { path: 'senderId', select: '_id displayName username' },
        })
        .lean(),
      Message.countDocuments(filter),
    ]);

    const hasMore = skip + pageMessages.length < totalCount;
    // Reverse before returning so client receives chronological ascending order
    return {
      messages: pageMessages.map(formatMessageRecord).reverse(),
      hasMoreEarlier: hasMore,
      total: totalCount,
    };
  }

  // Fetch newest messages matching filter (sorted descending from newest)
  const [messagesDesc, totalCount] = await Promise.all([
    Message.find(filter)
      .sort({ createdAt: -1 })
      .limit(limitNum)
      .populate('senderId', '_id displayName username avatarKey role')
      .populate('mediaAssetIds', '_id type mimeType sizeBytes originalName storageKey')
      .populate({
        path: 'replyToMessageId',
        select: '_id senderId senderRole content type createdAt',
        populate: { path: 'senderId', select: '_id displayName username' },
      })
      .lean(),
    Message.countDocuments({ conversationId: new Types.ObjectId(conversationId) }),
  ]);

  let hasMoreEarlier = false;
  if (messagesDesc.length === limitNum) {
    const oldestInBatch = messagesDesc[messagesDesc.length - 1];
    const olderCount = await Message.countDocuments({
      conversationId: new Types.ObjectId(conversationId),
      createdAt: { $lt: oldestInBatch.createdAt },
    });
    hasMoreEarlier = olderCount > 0;
  }

  // Reverse array so the mobile client renders chronologically from top to bottom
  return {
    messages: messagesDesc.map(formatMessageRecord).reverse(),
    hasMoreEarlier,
    total: totalCount,
  };
}

// ── 6. Send Message (Idempotency, Real-time Socket, Push Dispatch) ───────────
export async function sendMessage(
  conversationId: string,
  senderId: string,
  senderRole: Role,
  input: SendMessageInput,
): Promise<any> {
  const convObjId = new Types.ObjectId(conversationId);

  // Run conversation lookup and idempotency check concurrently
  const [conv, existing] = await Promise.all([
    Conversation.findById(convObjId).lean(),
    Message.findOne({
      conversationId: convObjId,
      idempotencyKey: input.idempotencyKey,
    })
      .populate('senderId', '_id displayName username avatarKey role')
      .populate('mediaAssetIds', '_id type mimeType sizeBytes originalName storageKey')
      .populate({
        path: 'replyToMessageId',
        select: '_id senderId senderRole content type createdAt',
        populate: { path: 'senderId', select: '_id displayName username' },
      })
      .lean(),
  ]);

  if (!conv) {
    throw ApiError.notFound('Conversation not found');
  }

  // RBAC Access validation
  if (senderRole === Role.CUSTOMER) {
    if (conv.customerId?.toString() !== senderId) {
      throw ApiError.forbidden('You can only send messages to your own conversation');
    }
  }

  if (existing) {
    return formatMessageRecord(existing);
  }

  const mediaAssetObjectIds = (input.mediaAssetIds || []).map((id) => new Types.ObjectId(id));
  const fallbackCaption =
    input.type === MessageType.IMAGE
      ? '📷 Photo'
      : input.type === MessageType.VIDEO
      ? '🎥 Video'
      : input.type === MessageType.VOICE
      ? '🎙️ Voice note'
      : input.type === MessageType.DOCUMENT
      ? '📄 Document'
      : '';
  const finalContent = input.content && input.content.trim().length > 0 ? input.content.trim() : fallbackCaption;

  const isCustomerSender = senderRole === Role.CUSTOMER;
  const now = new Date();

  // Check if the recipient is currently online and/or actively viewing this conversation room
  let isRecipientOnline = false;
  let isRecipientInConvRoom = false;

  if (isCustomerSender) {
    const activeStaff = presenceManager.getActiveStaffUsers();
    isRecipientOnline = activeStaff.length > 0;
    for (const staff of activeStaff) {
      if (await isUserInConversationRoom(staff.userId, conversationId)) {
        isRecipientInConvRoom = true;
        break;
      }
    }
  } else if (conv.type === ConversationType.CUSTOMER_SUPPORT) {
    const custIdStr = conv.customerId?.toString();
    if (custIdStr) {
      isRecipientOnline = presenceManager.isUserOnline(custIdStr);
      isRecipientInConvRoom = await isUserInConversationRoom(custIdStr, conversationId);
    }
  } else {
    const otherAdminId = conv.participantIds
      ?.map((p) => p.toString())
      .find((id) => id !== senderId);
    if (otherAdminId) {
      isRecipientOnline = presenceManager.isUserOnline(otherAdminId);
      isRecipientInConvRoom = await isUserInConversationRoom(otherAdminId, conversationId);
    }
  }

  const isImmediatelyDelivered = isRecipientOnline || isRecipientInConvRoom;
  const isImmediatelyRead = isRecipientInConvRoom;

  // Create message document with lock-free E11000 duplicate retry handling
  let createdId: Types.ObjectId;
  let createdAtDate: Date = now;
  try {
    const created = await Message.create({
      conversationId: convObjId,
      senderId: new Types.ObjectId(senderId),
      senderRole,
      type: input.type || MessageType.TEXT,
      content: finalContent,
      mediaAssetIds: mediaAssetObjectIds,
      idempotencyKey: input.idempotencyKey,
      replyToMessageId: input.replyToMessageId ? new Types.ObjectId(input.replyToMessageId) : undefined,
      isDelivered: isImmediatelyDelivered,
      deliveredAt: isImmediatelyDelivered ? now : undefined,
      isRead: isImmediatelyRead,
      readAt: isImmediatelyRead ? now : undefined,
    });
    createdId = created._id as Types.ObjectId;
    createdAtDate = created.createdAt;
  } catch (err: any) {
    // Concurrent duplicate request with identical idempotencyKey hit unique index at the same millisecond
    if (err?.code === 11000) {
      const winner = await Message.findOne({
        conversationId: convObjId,
        idempotencyKey: input.idempotencyKey,
      })
        .populate('senderId', '_id displayName username avatarKey role')
        .populate('mediaAssetIds', '_id type mimeType sizeBytes originalName storageKey')
        .populate({
          path: 'replyToMessageId',
          select: '_id senderId senderRole content type createdAt',
          populate: { path: 'senderId', select: '_id displayName username' },
        })
        .lean();
      if (winner) {
        return formatMessageRecord(winner);
      }
    }
    throw err;
  }

  // Atomically update conversation metadata & unread counters in parallel with message population & media linking
  const updateQuery: Record<string, any> = {
    lastMessageId: createdId,
    lastMessageAt: createdAtDate,
    lastMessage: finalContent,
    status: ConversationStatus.OPEN,
  };

  if (!isImmediatelyRead) {
    updateQuery.$inc = isCustomerSender
      ? { unreadByAdmin: 1 }
      : conv.type === ConversationType.ADMIN_INTERNAL
      ? { unreadByAdmin: 1 }
      : { unreadByCustomer: 1 };
  } else if (isCustomerSender) {
    updateQuery.adminReadAt = now;
  } else if (conv.type === ConversationType.CUSTOMER_SUPPORT) {
    updateQuery.customerReadAt = now;
  } else {
    updateQuery.adminReadAt = now;
  }

  const [message, updatedConv] = await Promise.all([
    Message.findById(createdId)
      .populate('senderId', '_id displayName username avatarKey role')
      .populate('mediaAssetIds', '_id type mimeType sizeBytes originalName storageKey')
      .populate({
        path: 'replyToMessageId',
        select: '_id senderId senderRole content type createdAt',
        populate: { path: 'senderId', select: '_id displayName username' },
      })
      .lean(),
    Conversation.findByIdAndUpdate(convObjId, updateQuery, { returnDocument: 'after' }).lean(),
    mediaAssetObjectIds.length > 0
      ? MediaAsset.updateMany(
          { _id: { $in: mediaAssetObjectIds } },
          { messageId: createdId },
        )
      : Promise.resolve(null),
  ]);

  const formattedMessage = formatMessageRecord(message!);

  // Real-time broadcast payload
  const socketPayload: RealtimeMessagePayload = {
    id: formattedMessage.id,
    conversationId,
    senderId,
    senderRole,
    senderName: formattedMessage.senderName,
    senderUsername: formattedMessage.senderUsername,
    senderAvatarKey: formattedMessage.senderAvatarKey,
    type: formattedMessage.type,
    content: formattedMessage.content,
    mediaAssets: formattedMessage.mediaAssets,
    idempotencyKey: formattedMessage.idempotencyKey,
    createdAt: formattedMessage.createdAt,
    isDelivered: formattedMessage.isDelivered,
    deliveredAt: formattedMessage.deliveredAt,
    isRead: formattedMessage.isRead,
    readAt: formattedMessage.readAt,
    replyToMessageId: formattedMessage.replyToMessageId,
    replyTo: formattedMessage.replyTo,
  };

  // 1. Broadcast to the active conversation room via Socket.IO + personal user rooms & admins room
  try {
    const io = getSocketIO();
    io.to(`conv:${conversationId}`).emit('message:new', socketPayload);

    // Also emit directly to recipient's personal user room so their app updates even outside the conversation screen
    let recipientId: string | undefined;
    if (isCustomerSender) {
      recipientId = conv.assignedAdminId?.toString();
      // Also broadcast to all admins so Admin Inbox and Super Admin overview update live
      io.to('admins').emit('message:new', socketPayload);
    } else if (conv.type === ConversationType.CUSTOMER_SUPPORT) {
      recipientId = conv.customerId?.toString();
    } else {
      // ADMIN_INTERNAL: find the other participant
      recipientId = conv.participantIds
        ?.map((p: any) => extractRefId(p))
        .find((id: string) => id && id !== senderId);
    }

    if (recipientId) {
      io.to(`user:${recipientId}`).emit('message:new', socketPayload);
    }

    // Emit live conversation:updated using atomic unread counters from MongoDB
    const updatedPayload = {
      conversationId,
      lastMessage: formattedMessage.content || (formattedMessage.type === 'IMAGE' ? '📷 Photo' : 'Media attachment'),
      lastMessageAt: formattedMessage.createdAt,
      unreadByAdmin: updatedConv?.unreadByAdmin ?? (isImmediatelyRead ? 0 : (conv.unreadByAdmin ?? 0) + (isCustomerSender ? 1 : 0)),
      unreadByCustomer: updatedConv?.unreadByCustomer ?? (isImmediatelyRead ? 0 : (conv.unreadByCustomer ?? 0) + (isCustomerSender ? 0 : 1)),
      lastMessageSenderId: senderId,
      lastMessageSenderRole: senderRole,
      lastMessageIsDelivered: formattedMessage.isDelivered,
      lastMessageDeliveredAt: formattedMessage.deliveredAt,
      lastMessageIsRead: formattedMessage.isRead,
      lastMessageReadAt: formattedMessage.readAt,
    };

    io.to(`conv:${conversationId}`).emit('conversation:updated', updatedPayload);
    if (conv.customerId) {
      io.to(`user:${conv.customerId.toString()}`).emit('conversation:updated', updatedPayload);
    }
    if (conv.assignedAdminId) {
      io.to(`user:${conv.assignedAdminId.toString()}`).emit('conversation:updated', updatedPayload);
    }
    if (conv.type === ConversationType.ADMIN_INTERNAL && Array.isArray(conv.participantIds)) {
      for (const pId of conv.participantIds) {
        const idStr = extractRefId(pId);
        if (idStr) {
          io.to(`user:${idStr}`).emit('conversation:updated', updatedPayload);
        }
      }
    } else {
      io.to('admins').emit('conversation:updated', updatedPayload);
    }
  } catch (err: any) {
    console.warn('[ConversationService] Socket broadcast failed:', err?.message);
  }

  // 2. Background push notification dispatch if recipient is offline / closed app
  void (async () => {
    try {
      let recipientId: string | undefined;

      if (isCustomerSender) {
        recipientId = conv.assignedAdminId?.toString();
      } else if (conv.type === ConversationType.CUSTOMER_SUPPORT) {
        recipientId = conv.customerId?.toString();
      } else {
        recipientId = conv.participantIds
          ?.map((p: any) => extractRefId(p))
          .find((id: string) => id && id !== senderId);
      }

      if (recipientId) {
        const isFocusedInRoom = await isUserInConversationRoom(recipientId, conversationId);

        if (!isFocusedInRoom) {
          // If sending to customer, resolve brand support name (Customer Care) from hot in-memory cache
          let pushTitle = formattedMessage.senderName;
          if (!isCustomerSender && conv.type === ConversationType.CUSTOMER_SUPPORT) {
            const company = await getCompanySettings();
            pushTitle = company?.supportDisplayName || 'Customer Care';
          }

          await notifyUserDevices(
            recipientId,
            pushTitle,
            formattedMessage.content || 'Sent an attachment',
            {
              conversationId,
              messageId: formattedMessage.id,
              type: 'NEW_MESSAGE',
            },
          );
        }
      }
    } catch (err: any) {
      console.warn('[ConversationService] Push notification check failed:', err?.message);
    }
  })();

  return formattedMessage;
}

// ── 7. Mark Conversation Read ────────────────────────────────────────────────
export async function markConversationRead(
  conversationId: string,
  callerId: string,
  callerRole: Role,
): Promise<void> {
  const convObjId = new Types.ObjectId(conversationId);
  const conv = await Conversation.findById(convObjId).select('type customerId assignedAdminId').lean();
  if (!conv) {
    throw ApiError.notFound('Conversation not found');
  }

  const isCustomer = callerRole === Role.CUSTOMER;
  const now = new Date();

  let messageFilter: Record<string, any>;
  let convUpdate: Record<string, any>;

  if (isCustomer) {
    if (conv.customerId?.toString() !== callerId) {
      throw ApiError.forbidden('You do not have access to this conversation');
    }

    messageFilter = {
      conversationId: convObjId,
      senderRole: { $in: [Role.ADMIN, Role.SUPER_ADMIN] },
      isRead: { $ne: true },
    };
    convUpdate = {
      unreadByCustomer: 0,
      customerReadAt: now,
    };
  } else {
    messageFilter =
      conv.type === ConversationType.CUSTOMER_SUPPORT
        ? {
            conversationId: convObjId,
            senderRole: Role.CUSTOMER,
            isRead: { $ne: true },
          }
        : {
            conversationId: convObjId,
            senderId: { $ne: new Types.ObjectId(callerId) },
            isRead: { $ne: true },
          };
    convUpdate = {
      unreadByAdmin: 0,
      adminReadAt: now,
    };
  }

  // Run message batch update and conversation counter reset in parallel, then read populated lastMessageId
  await Message.updateMany(messageFilter, {
    $set: { isDelivered: true, deliveredAt: now, isRead: true, readAt: now },
  });

  const updatedConv = await Conversation.findByIdAndUpdate(convObjId, convUpdate, { returnDocument: 'after' })
    .populate('lastMessageId')
    .lean();

  const lastMsg: any =
    updatedConv?.lastMessageId && typeof updatedConv.lastMessageId === 'object'
      ? updatedConv.lastMessageId
      : null;

  // Broadcast read event and updated unread counts to rooms
  try {
    const io = getSocketIO();
    const readPayload = {
      conversationId,
      userId: callerId,
      readerRole: callerRole,
      readAt: now.toISOString(),
    };

    io.to(`conv:${conversationId}`).emit('conversation:read', readPayload);
    if (conv.customerId) {
      io.to(`user:${conv.customerId.toString()}`).emit('conversation:read', readPayload);
    }
    if (conv.assignedAdminId) {
      io.to(`user:${conv.assignedAdminId.toString()}`).emit('conversation:read', readPayload);
    }
    io.to('admins').emit('conversation:read', readPayload);

    if (updatedConv) {
      const lastMessageIsRead = Boolean(lastMsg?.isRead || lastMsg?.readAt);
      const lastMessageIsDelivered = Boolean(
        lastMsg?.isDelivered || lastMsg?.deliveredAt || lastMessageIsRead
      );
      const updatedPayload = {
        conversationId,
        lastMessage: lastMsg?.content || updatedConv.lastMessage || '',
        lastMessageAt: updatedConv.lastMessageAt?.toISOString() || new Date().toISOString(),
        unreadByAdmin: updatedConv.unreadByAdmin ?? 0,
        unreadByCustomer: updatedConv.unreadByCustomer ?? 0,
        lastMessageSenderId: lastMsg ? extractRefId(lastMsg.senderId) : undefined,
        lastMessageSenderRole: lastMsg?.senderRole,
        lastMessageIsDelivered,
        lastMessageDeliveredAt: lastMsg?.deliveredAt
          ? new Date(lastMsg.deliveredAt).toISOString()
          : undefined,
        lastMessageIsRead,
        lastMessageReadAt: lastMsg?.readAt ? new Date(lastMsg.readAt).toISOString() : undefined,
        customerReadAt: updatedConv.customerReadAt?.toISOString(),
        adminReadAt: updatedConv.adminReadAt?.toISOString(),
      };

      io.to(`conv:${conversationId}`).emit('conversation:updated', updatedPayload);
      if (updatedConv.customerId) {
        io.to(`user:${updatedConv.customerId.toString()}`).emit('conversation:updated', updatedPayload);
      }
      if (updatedConv.assignedAdminId) {
        io.to(`user:${updatedConv.assignedAdminId.toString()}`).emit('conversation:updated', updatedPayload);
      }
      io.to('admins').emit('conversation:updated', updatedPayload);
    }
  } catch {
    // Non-blocking
  }
}

// ── 7b. Mark Pending Messages as Delivered When User Comes Online ────────────
export async function markConversationsDeliveredForUser(
  userId: string,
  role: Role | string,
): Promise<void> {
  try {
    const now = new Date();
    const io = getSocketIO();

    if (role === Role.CUSTOMER) {
      const conv = await Conversation.findOne({
        customerId: new Types.ObjectId(userId),
        type: ConversationType.CUSTOMER_SUPPORT,
      }).lean();

      if (!conv) return;

      const convId = conv._id.toString();
      const res = await Message.updateMany(
        {
          conversationId: conv._id,
          senderRole: { $in: [Role.ADMIN, Role.SUPER_ADMIN] },
          isDelivered: { $ne: true },
        },
        { $set: { isDelivered: true, deliveredAt: now } },
      );

      if (res.modifiedCount > 0) {
        const deliveredPayload = {
          conversationId: convId,
          recipientId: userId,
          recipientRole: Role.CUSTOMER,
          deliveredAt: now.toISOString(),
        };
        io.to(`conv:${convId}`).emit('conversation:delivered', deliveredPayload);
        io.to('admins').emit('conversation:delivered', deliveredPayload);
      }
    } else {
      // Staff member came online: mark undelivered customer messages across open support threads as delivered
      const undeliveredMessages = await Message.find({
        senderRole: Role.CUSTOMER,
        isDelivered: { $ne: true },
      })
        .select('conversationId')
        .lean();

      if (undeliveredMessages.length === 0) return;

      const affectedConvIds = Array.from(
        new Set(undeliveredMessages.map((m) => m.conversationId.toString()))
      );

      await Message.updateMany(
        {
          conversationId: { $in: affectedConvIds.map((id) => new Types.ObjectId(id)) },
          senderRole: Role.CUSTOMER,
          isDelivered: { $ne: true },
        },
        { $set: { isDelivered: true, deliveredAt: now } },
      );

      const convs = await Conversation.find({
        _id: { $in: affectedConvIds.map((id) => new Types.ObjectId(id)) },
      })
        .select('_id customerId')
        .lean();

      for (const c of convs) {
        const convId = c._id.toString();
        const deliveredPayload = {
          conversationId: convId,
          recipientId: userId,
          recipientRole: role,
          deliveredAt: now.toISOString(),
        };
        io.to(`conv:${convId}`).emit('conversation:delivered', deliveredPayload);
        if (c.customerId) {
          io.to(`user:${c.customerId.toString()}`).emit('conversation:delivered', deliveredPayload);
        }
      }
    }
  } catch {
    // Non-blocking
  }
}

// ── 8. Assign Admin to Conversation (Admin/Super Admin only) ──────────────────
export async function assignAdminToConversation(
  conversationId: string,
  adminId: string,
): Promise<IConversation> {
  const admin = await User.findById(adminId);
  if (!admin || admin.role === Role.CUSTOMER) {
    throw ApiError.badRequest('Invalid admin user ID');
  }

  const conv = await populateConversationDetails<Promise<IConversation | null>>(
    Conversation.findByIdAndUpdate(
      conversationId,
      { assignedAdminId: new Types.ObjectId(adminId) },
      { returnDocument: 'after' },
    ),
  );

  if (!conv) {
    throw ApiError.notFound('Conversation not found');
  }

  return formatConversationRecord(conv);
}

// ── 9. Update Conversation Status (Admin/Super Admin only) ────────────────────
export async function updateConversationStatus(
  conversationId: string,
  status: ConversationStatus,
): Promise<IConversation> {
  const conv = await populateConversationDetails<Promise<IConversation | null>>(
    Conversation.findByIdAndUpdate(
      conversationId,
      { status },
      { returnDocument: 'after' },
    ),
  );

  if (!conv) {
    throw ApiError.notFound('Conversation not found');
  }

  return formatConversationRecord(conv);
}

// ── 10. Operational Metrics for Admin Inbox ──────────────────────────────────
export async function getConversationStats(callerId: string): Promise<{
  totalCustomers: number;
  totalAdmins: number;
  unassignedQueue: number;
  activeInquiries: number;
  unreadCount: number;
}> {
  const [totalCustomers, totalAdmins, unassignedQueue, activeInquiries, userUnread] = await Promise.all([
    User.countDocuments({ role: Role.CUSTOMER, accountStatus: AccountStatus.ACTIVE }),
    User.countDocuments({ role: { $in: [Role.ADMIN, Role.SUPER_ADMIN] }, accountStatus: AccountStatus.ACTIVE }),
    Conversation.countDocuments({
      type: ConversationType.CUSTOMER_SUPPORT,
      assignedAdminId: null,
      status: { $ne: ConversationStatus.CLOSED },
    }),
    Conversation.countDocuments({
      type: ConversationType.CUSTOMER_SUPPORT,
      status: { $ne: ConversationStatus.CLOSED },
    }),
    Conversation.aggregate([
      { $match: { assignedAdminId: new Types.ObjectId(callerId) } },
      { $group: { _id: null, total: { $sum: '$unreadByAdmin' } } },
    ]),
  ]);

  return {
    totalCustomers,
    totalAdmins,
    unassignedQueue,
    activeInquiries,
    unreadCount: userUnread[0]?.total ?? 0,
  };
}

// ── 11. Pin Message in Conversation ──────────────────────────────────────────
export async function pinMessage(
  conversationId: string,
  messageId: string,
  callerId: string,
): Promise<any> {
  const message = await Message.findById(messageId).select('_id conversationId').lean();
  if (!message || message.conversationId.toString() !== conversationId) {
    throw ApiError.notFound('Message not found in this conversation');
  }

  // Atomically replace pins array in a single database round-trip
  const updatedConv = await populateConversationDetails<Promise<IConversation | null>>(
    Conversation.findByIdAndUpdate(
      conversationId,
      {
        $set: {
          pins: [
            {
              messageId: message._id as Types.ObjectId,
              pinnedBy: new Types.ObjectId(callerId),
              pinnedAt: new Date(),
              expiresAt: messageExpiresAt(),
            },
          ],
        },
      },
      { returnDocument: 'after' },
    ),
  );

  if (!updatedConv) {
    throw ApiError.notFound('Conversation not found');
  }

  const formatted = formatConversationRecord(updatedConv);

  try {
    const io = getSocketIO();
    const pinPayload = {
      conversationId,
      pins: formatted.pins,
    };
    io.to(`conv:${conversationId}`).emit('conversation:pinned', pinPayload);
    io.to('admins').emit('conversation:pinned', pinPayload);
    if (updatedConv.customerId) {
      io.to(`user:${extractRefId(updatedConv.customerId)}`).emit('conversation:pinned', pinPayload);
    }
  } catch {
    // Non-blocking
  }

  return formatted;
}

// ── 12. Unpin Message in Conversation ────────────────────────────────────────
export async function unpinMessage(
  conversationId: string,
  messageId?: string,
): Promise<any> {
  const updateOp =
    !messageId || messageId === 'all' || messageId === '[object Object]'
      ? { $set: { pins: [] } }
      : { $pull: { pins: { messageId: new Types.ObjectId(messageId) } } };

  const updatedConv = await populateConversationDetails<Promise<IConversation | null>>(
    Conversation.findByIdAndUpdate(conversationId, updateOp, { returnDocument: 'after' }),
  );

  if (!updatedConv) {
    throw ApiError.notFound('Conversation not found');
  }

  const formatted = formatConversationRecord(updatedConv);

  try {
    const io = getSocketIO();
    const pinPayload = {
      conversationId,
      pins: formatted.pins,
    };
    io.to(`conv:${conversationId}`).emit('conversation:pinned', pinPayload);
    io.to('admins').emit('conversation:pinned', pinPayload);
    if (updatedConv.customerId) {
      io.to(`user:${extractRefId(updatedConv.customerId)}`).emit('conversation:pinned', pinPayload);
    }
  } catch {
    // Non-blocking
  }

  return formatted;
}

// ── 13. Delete Individual Message (Soft Delete with Security Placeholder) ───────
export async function deleteMessageForEveryone(
  conversationId: string,
  messageId: string,
  requesterId: string,
  requesterRole: Role,
): Promise<{ success: boolean; messageId: string; conversationId: string }> {
  const message = await Message.findById(messageId);
  if (!message || message.conversationId.toString() !== conversationId) {
    throw ApiError.notFound('Message not found');
  }

  const senderIdStr = extractRefId(message.senderId);
  const isSender = senderIdStr === requesterId;
  const isAdmin = requesterRole === Role.ADMIN || requesterRole === Role.SUPER_ADMIN;

  if (!isSender && !isAdmin) {
    throw ApiError.forbidden('You can only delete messages sent by yourself');
  }

  message.isDeleted = true;
  message.deletedAt = new Date();
  message.deletedBy = new Types.ObjectId(requesterId);
  message.content = 'This message was deleted';
  message.mediaAssetIds = [];
  await message.save();

  // If this was the last message of the conversation, update conversation.lastMessage
  const conv = await Conversation.findById(conversationId);
  if (conv && conv.lastMessageId?.toString() === messageId) {
    conv.lastMessage = 'This message was deleted';
    await conv.save();
  }

  // Broadcast deletion event via Socket.IO
  try {
    const io = getSocketIO();
    const payload = { messageId, conversationId };
    io.to(`conv:${conversationId}`).emit('message:deleted', payload);
    io.to('admins').emit('message:deleted', payload);
  } catch {
    // Non-blocking
  }

  return { success: true, messageId, conversationId };
}


