import { Schema, model, type Document, type Types } from 'mongoose';
import { Role } from './types/enums.js';
import { AUDIT_LOG_TTL_SECONDS } from './types/common.js';
import { toJSONPlugin } from './plugins/toJSON.js';

// ── Interface ──────────────────────────────────────────────────────────────

export interface IAuditLog extends Document {
  actorId?:    Types.ObjectId;    // null = system action
  actorRole?:  Role;
  action:      string;            // e.g. "user.suspend", "broadcast.send"
  targetType?: string;            // e.g. "User", "Conversation"
  targetId?:   Types.ObjectId;
  metadata?:   Record<string, unknown>; // before/after diff for sensitive ops
  ipAddress?:  string;
  userAgent?:  string;
  createdAt:   Date;
  // Retention: 1 year — enforced by TTL index
}

// ── Schema ─────────────────────────────────────────────────────────────────

const auditLogSchema = new Schema<IAuditLog>(
  {
    actorId:    { type: Schema.Types.ObjectId, ref: 'User' },
    actorRole:  { type: String, enum: Object.values(Role) },
    action:     { type: String, required: true, maxlength: 100 },
    targetType: { type: String, maxlength: 50 },
    targetId:   { type: Schema.Types.ObjectId },
    metadata:   { type: Schema.Types.Mixed },
    ipAddress:  { type: String, maxlength: 45 },   // IPv6 max length
    userAgent:  { type: String, maxlength: 500 },
  },
  {
    timestamps:  { createdAt: true, updatedAt: false },
    capped:      false,   // keep as regular collection (support queries/indexes)
  },
);

// ── Plugins & Indexes ──────────────────────────────────────────────────────

auditLogSchema.plugin(toJSONPlugin);

// 1-year retention TTL
auditLogSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: AUDIT_LOG_TTL_SECONDS },
);

// Queries: all actions by an actor / all events on a target
auditLogSchema.index({ actorId: 1 });
auditLogSchema.index({ targetId: 1 });

// ── Model ──────────────────────────────────────────────────────────────────

export const AuditLog = model<IAuditLog>('AuditLog', auditLogSchema);
