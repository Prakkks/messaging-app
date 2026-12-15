/**
 * endpoints.ts — Unified API Endpoints Registry (Single Source of Truth).
 *
 * Requirements:
 *  - No hardcoded URL strings or duplicate endpoint definitions in call sites.
 *  - Organized into distinct domain namespaces.
 *  - Parameterized helpers for dynamic URLs (e.g. details, sub-resources).
 */

export const AUTH_PATH_PREFIX = '/auth' as const;
const AUTH = AUTH_PATH_PREFIX;
const CONVERSATIONS = '/conversations' as const;
const BROADCASTS = '/broadcasts' as const;
const CUSTOMERS = '/customers' as const;
const ADMINS = '/admins' as const;
const USERS = '/users' as const;
const MEDIA = '/media' as const;
const NOTIFICATIONS = '/notifications' as const;

export const AuthEndpoint = {
  LOGIN:           `${AUTH}/login`,
  REFRESH:         `${AUTH}/refresh`,
  LOGOUT:          `${AUTH}/logout`,
  ME:              `${AUTH}/me`,
  CREATE_ADMIN:    `${AUTH}/admins`,
  CREATE_CUSTOMER: `${AUTH}/customers`,
} as const;

export const ConversationEndpoint = {
  LIST:            CONVERSATIONS,
  STATS:           `${CONVERSATIONS}/stats`,
  ACTIVE:          `${CONVERSATIONS}/active`,
  WITH_USER:       (userId: string) => `${CONVERSATIONS}/with-user/${userId}`,
  DETAIL:          (id: string) => `${CONVERSATIONS}/${id}`,
  MESSAGES:        (id: string) => `${CONVERSATIONS}/${id}/messages`,
  SEND_MESSAGE:    (id: string) => `${CONVERSATIONS}/${id}/messages`,
  MARK_READ:       (id: string) => `${CONVERSATIONS}/${id}/read`,
  CLOSE:           (id: string) => `${CONVERSATIONS}/${id}/status`,
  STATUS:          (id: string) => `${CONVERSATIONS}/${id}/status`,
  ASSIGN:          (id: string) => `${CONVERSATIONS}/${id}/assign`,
  PIN_MESSAGE:     (id: string, messageId: string) => `${CONVERSATIONS}/${id}/pins/${messageId}`,
  UNPIN_MESSAGE:   (id: string, messageId: string) => `${CONVERSATIONS}/${id}/pins/${messageId}`,
} as const;

export const BroadcastEndpoint = {
  LIST:            BROADCASTS,
  HISTORY:         `${BROADCASTS}/history`,
  SEND:            `${BROADCASTS}/send`,
  GROUPS:          `${BROADCASTS}/groups`,
  GROUP_DETAIL:    (id: string) => `${BROADCASTS}/groups/${id}`,
} as const;

export const CustomerEndpoint = {
  LIST:            CUSTOMERS,
  CREATE:          CUSTOMERS,
  DETAIL:          (id: string) => `${CUSTOMERS}/${id}`,
  UPDATE:          (id: string) => `${CUSTOMERS}/${id}`,
  UPDATE_STATUS:   (id: string) => `${CUSTOMERS}/${id}/status`,
  ADJUST_POINTS:   (id: string) => `${CUSTOMERS}/${id}/points`,
  BULK_POINTS:     `${CUSTOMERS}/points/bulk`,
  RESET_PASSWORD:  (id: string) => `${CUSTOMERS}/${id}/reset-password`,
  DELETE:          (id: string) => `${CUSTOMERS}/${id}`,
} as const;

export const AdminEndpoint = {
  LIST:            ADMINS,
  CREATE:          ADMINS,
  DETAIL:          (id: string) => `${ADMINS}/${id}`,
  UPDATE:          (id: string) => `${ADMINS}/${id}`,
  UPDATE_STATUS:   (id: string) => `${ADMINS}/${id}/status`,
  RESET_PASSWORD:  (id: string) => `${ADMINS}/${id}/reset-password`,
  DELETE:          (id: string) => `${ADMINS}/${id}`,
} as const;

export const AppEndpoint = {
  INIT:            '/app/init',
} as const;

export const UserEndpoint = {
  ME:                  `${USERS}/me`,
  UPDATE_ME:           `${USERS}/me`,
  AVATAR:              `${USERS}/me/avatar`,
  CHANGE_PASSWORD:     `${USERS}/me/change-password`,
  DIRECTORY:           USERS,
  ACTIVE_NOW:          `${USERS}/presence/active`,
  REGISTER_PUSH_TOKEN: `${USERS}/me/device/push-token`,
  PROFILE:             (id: string) => `${USERS}/${id}`,
  UPDATE_ROLE:         (id: string) => `${USERS}/${id}/role`,
} as const;

export const MediaEndpoint = {
  UPLOAD: `${MEDIA}/upload`,
  DETAIL: (id: string) => `${MEDIA}/${id}`,
} as const;

export const NotificationEndpoint = {
  LIST: NOTIFICATIONS,
  MARK_READ: (id: string) => `${NOTIFICATIONS}/${id}/read`,
  READ_ALL: `${NOTIFICATIONS}/read-all`,
  DELETE: (id: string) => `${NOTIFICATIONS}/${id}`,
} as const;

export const ApiEndpoints = {
  AUTH: AuthEndpoint,
  APP: AppEndpoint,
  CONVERSATIONS: ConversationEndpoint,
  BROADCASTS: BroadcastEndpoint,
  CUSTOMERS: CustomerEndpoint,
  ADMINS: AdminEndpoint,
  USERS: UserEndpoint,
  MEDIA: MediaEndpoint,
  NOTIFICATIONS: NotificationEndpoint,
} as const;
