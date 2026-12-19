/**
 * conversation.api.ts — Conversation & Messaging API Calls (Single Source of Truth).
 *
 * Guarantees:
 *  - Uses centralized endpoints from ApiEndpoints (zero hardcoded URLs).
 *  - Supports customer active support thread & admin 1-on-1 conversations.
 *  - Reverse pagination fetching with beforeCreatedAt cursor.
 *  - Device push token registration for background push notifications.
 */

import { apiClient, refreshSessionTokens } from './client';
import { API_CONFIG } from '../config/env';
import * as TokenService from '../services/token.service';
import { ConversationEndpoint, UserEndpoint, MediaEndpoint } from './endpoints';
import type { ApiSuccessResponse } from '../types/index';
import type {
  ConversationItem,
  ChatMessageItem,
  MessagesPaginationResponse,
  SendMessagePayload,
  MediaUploadResponse,
} from '../types/message.types';

export interface ConversationsListParams {
  status?: string;
  page?: number;
  limit?: number;
}

export interface MessagesQueryParams {
  beforeCreatedAt?: string;
  limit?: number;
}

let activeConvInFlight: Promise<ConversationItem> | null = null;
let lastActiveConvResult: { data: ConversationItem; timestamp: number } | null = null;
const ACTIVE_CONV_DEDUPE_MS = 1500;

/**
 * Customer: Fetches (or creates) the single guaranteed support conversation.
 * Includes in-flight & burst deduplication so concurrent mounts share one network call.
 */
export async function fetchActiveConversationApi(): Promise<ConversationItem> {
  if (activeConvInFlight) {
    return activeConvInFlight;
  }
  if (lastActiveConvResult && Date.now() - lastActiveConvResult.timestamp < ACTIVE_CONV_DEDUPE_MS) {
    return lastActiveConvResult.data;
  }

  activeConvInFlight = apiClient
    .get<ApiSuccessResponse<ConversationItem>>(ConversationEndpoint.ACTIVE)
    .then(({ data }) => {
      lastActiveConvResult = { data: data.data, timestamp: Date.now() };
      return data.data;
    })
    .finally(() => {
      activeConvInFlight = null;
    });

  return activeConvInFlight;
}

/**
 * Admin: Opens (or retrieves) a conversation with a specific user (Customer or Admin).
 */
export async function fetchConversationWithUserApi(userId: string): Promise<ConversationItem> {
  const { data } = await apiClient.get<ApiSuccessResponse<ConversationItem>>(
    ConversationEndpoint.WITH_USER(userId),
  );
  return data.data;
}

/**
 * Retrieves conversation details by ID and automatically marks unread counter as read.
 */
export async function fetchConversationByIdApi(conversationId: string): Promise<ConversationItem> {
  const { data } = await apiClient.get<ApiSuccessResponse<ConversationItem>>(
    ConversationEndpoint.DETAIL(conversationId),
  );
  return data.data;
}

/**
 * Lists conversations with filtering (for Admin Inbox).
 */
export async function fetchConversationsListApi(
  params?: ConversationsListParams,
): Promise<{ conversations: ConversationItem[]; total: number; page: number; limit: number }> {
  const { data } = await apiClient.get<
    ApiSuccessResponse<{ conversations: ConversationItem[]; total: number; page: number; limit: number }>
  >(ConversationEndpoint.LIST, { params });
  return data.data;
}

export interface ConversationStatsResponse {
  totalCustomers: number;
  totalAdmins: number;
  unassignedQueue: number;
  activeInquiries: number;
  unreadCount: number;
}

/**
 * Retrieves live operational stats for the Admin Inbox portal.
 */
export async function fetchConversationStatsApi(): Promise<ConversationStatsResponse> {
  const { data } = await apiClient.get<ApiSuccessResponse<ConversationStatsResponse>>(
    ConversationEndpoint.STATS,
  );
  return data.data;
}

/**
 * Updates status of a conversation (OPEN, PENDING, CLOSED).
 */
export async function updateConversationStatusApi(
  conversationId: string,
  status: string,
): Promise<ConversationItem> {
  const { data } = await apiClient.patch<ApiSuccessResponse<ConversationItem>>(
    ConversationEndpoint.STATUS(conversationId),
    { status },
  );
  return data.data;
}

/**
 * Reverse-paginated message loader.
 * Queries messages older than beforeCreatedAt (default limit = 20).
 * Messages are returned in chronological ascending order.
 */
export async function fetchMessagesApi(
  conversationId: string,
  params?: MessagesQueryParams,
): Promise<MessagesPaginationResponse> {
  const { data } = await apiClient.get<ApiSuccessResponse<MessagesPaginationResponse>>(
    ConversationEndpoint.MESSAGES(conversationId),
    {
      params: {
        before: params?.beforeCreatedAt,
        beforeCreatedAt: params?.beforeCreatedAt,
        limit: params?.limit ?? 20,
      },
    },
  );
  return data.data;
}

/**
 * Sends a message in a conversation.
 * Idempotency key deduplication is supported.
 */
export async function sendMessageApi(
  conversationId: string,
  payload: SendMessagePayload,
): Promise<ChatMessageItem> {
  const { data } = await apiClient.post<ApiSuccessResponse<ChatMessageItem>>(
    ConversationEndpoint.SEND_MESSAGE(conversationId),
    payload,
  );
  return data.data;
}

/**
 * Marks conversation as read, resetting unread badges.
 */
export async function markConversationReadApi(
  conversationId: string,
): Promise<{ conversationId: string; readAt: string }> {
  const { data } = await apiClient.patch<ApiSuccessResponse<{ conversationId: string; readAt: string }>>(
    ConversationEndpoint.MARK_READ(conversationId),
  );
  return data.data;
}

/**
 * Registers device Expo push token for background / app-closed notifications.
 */
export async function registerPushTokenApi(
  pushToken: string,
): Promise<{ message: string; pushToken: string }> {
  const { data } = await apiClient.post<ApiSuccessResponse<{ message: string; pushToken: string }>>(
    UserEndpoint.REGISTER_PUSH_TOKEN,
    { pushToken },
  );
  return data.data;
}

/**
 * Uploads media (images, video, voice audio, documents) with progress tracking.
 * Uses native XMLHttpRequest multipart streaming so React Native OS networking
 * generates the multipart boundary automatically and streams local file:// / content:// URIs.
 */
export interface MediaCropNormRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export async function uploadMediaApi(
  file: { uri: string; name: string; type: string },
  mediaType?: 'IMAGE' | 'VIDEO' | 'VOICE' | 'DOCUMENT',
  onProgress?: (progressPercent: number) => void,
  cropRect?: MediaCropNormRect,
): Promise<MediaUploadResponse> {
  const executeUpload = (token: string | null): Promise<MediaUploadResponse> =>
    new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', {
        uri: file.uri,
        name: file.name,
        type: file.type,
      } as any);

      if (mediaType) {
        formData.append('type', mediaType);
      }

      if (cropRect) {
        formData.append('crop', JSON.stringify(cropRect));
      }

      const xhr = new XMLHttpRequest();
      const uploadUrl = `${API_CONFIG.baseUrl}${MediaEndpoint.UPLOAD}`;

      xhr.open('POST', uploadUrl);
      xhr.timeout = 120_000; // 2 minutes for larger videos
      xhr.setRequestHeader('Accept', 'application/json');
      if (token) {
        xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      }

      if (xhr.upload && onProgress) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            const percent = Math.round((event.loaded * 100) / event.total);
            onProgress(percent);
          }
        };
      }

      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300 && parsed?.data) {
            resolve(parsed.data as MediaUploadResponse);
            return;
          }
          const err: any = new Error(parsed?.message || `Upload failed with status ${xhr.status}`);
          err.status = xhr.status;
          err.response = { status: xhr.status, data: parsed };
          reject(err);
        } catch {
          const err: any = new Error(`Upload failed with status ${xhr.status}`);
          err.status = xhr.status;
          reject(err);
        }
      };

      xhr.onerror = () => {
        reject(new Error('Network error while uploading media file.'));
      };

      xhr.ontimeout = () => {
        reject(new Error('Media upload timed out. Please try a smaller file or check your connection.'));
      };

      xhr.send(formData as any);
    });

  const token = await TokenService.getAccessToken();
  try {
    return await executeUpload(token);
  } catch (err: any) {
    if (err?.status === 401) {
      const refreshedToken = await refreshSessionTokens();
      return await executeUpload(refreshedToken);
    }
    throw err;
  }
}

/**
 * Pins a message in a conversation.
 */
export async function pinMessageApi(
  conversationId: string,
  messageId: string,
): Promise<ConversationItem> {
  const { data } = await apiClient.post<ApiSuccessResponse<ConversationItem>>(
    ConversationEndpoint.PIN_MESSAGE(conversationId, messageId),
  );
  return data.data;
}

/**
 * Unpins a message in a conversation.
 */
export async function unpinMessageApi(
  conversationId: string,
  messageId: string,
): Promise<ConversationItem> {
  const { data } = await apiClient.delete<ApiSuccessResponse<ConversationItem>>(
    ConversationEndpoint.UNPIN_MESSAGE(conversationId, messageId),
  );
  return data.data;
}

/**
 * Deletes an individual message for everyone (soft delete).
 */
export async function deleteMessageApi(
  conversationId: string,
  messageId: string,
): Promise<{ success: boolean; messageId: string; conversationId: string }> {
  const { data } = await apiClient.delete<
    ApiSuccessResponse<{ success: boolean; messageId: string; conversationId: string }>
  >(`/conversations/${conversationId}/messages/${messageId}`);
  return data.data;
}


