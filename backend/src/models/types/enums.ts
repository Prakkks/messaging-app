/**
 * Centralized string enums for the entire backend.
 * Import from here — never define enum values inline in models.
 */

export enum Role {
  CUSTOMER   = 'CUSTOMER',
  ADMIN      = 'ADMIN',
  SUPER_ADMIN = 'SUPER_ADMIN',
}

export enum AccountStatus {
  ACTIVE      = 'ACTIVE',
  SUSPENDED   = 'SUSPENDED',
  DEACTIVATED = 'DEACTIVATED',
}

export enum BusinessStatus {
  NEW             = 'NEW',
  INTERESTED      = 'INTERESTED',
  FOLLOW_UP       = 'FOLLOW_UP',
  NEGOTIATION     = 'NEGOTIATION',
  CONVERTED       = 'CONVERTED',
  NOT_INTERESTED  = 'NOT_INTERESTED',
}

export enum ConversationType {
  CUSTOMER_SUPPORT = 'CUSTOMER_SUPPORT',
  ADMIN_INTERNAL   = 'ADMIN_INTERNAL',
}

export enum ConversationStatus {
  OPEN    = 'OPEN',
  PENDING = 'PENDING',
  CLOSED  = 'CLOSED',
}

export enum MessageType {
  TEXT     = 'TEXT',
  IMAGE    = 'IMAGE',
  VIDEO    = 'VIDEO',
  VOICE    = 'VOICE',
  DOCUMENT = 'DOCUMENT',
  FORWARD  = 'FORWARD',
}

export enum MediaType {
  IMAGE    = 'IMAGE',
  VIDEO    = 'VIDEO',
  VOICE    = 'VOICE',
  DOCUMENT = 'DOCUMENT',
}

export enum MediaProvider {
  S3    = 'S3',
  R2    = 'R2',
  LOCAL = 'LOCAL',
}

export enum ScanStatus {
  PENDING = 'PENDING',
  CLEAN   = 'CLEAN',
  FLAGGED = 'FLAGGED',
}

export enum BroadcastStatus {
  DRAFT     = 'DRAFT',
  SCHEDULED = 'SCHEDULED',
  SENDING   = 'SENDING',
  SENT      = 'SENT',
  FAILED    = 'FAILED',
}

export enum NotificationType {
  NEW_MESSAGE = 'NEW_MESSAGE',
  MENTION     = 'MENTION',
  BROADCAST   = 'BROADCAST',
  SYSTEM      = 'SYSTEM',
}

export enum DevicePlatform {
  IOS     = 'ios',
  ANDROID = 'android',
  WEB     = 'web',
}
