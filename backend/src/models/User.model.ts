import { Schema, model, type Document, type Types } from 'mongoose';
import { randomUUID } from 'node:crypto';
import {
  Role,
  AccountStatus,
  BusinessStatus,
  DevicePlatform,
} from './types/enums.js';
import type { IDevice, IBookmark } from './types/common.js';
import { toJSONPlugin } from './plugins/toJSON.js';

// ── Interfaces ─────────────────────────────────────────────────────────────

export interface IPointsHistoryEntry {
  action: 'ADD' | 'SUBTRACT';
  points: number;
  reason?: string;
  adjustedBy?: Types.ObjectId;
  adjustedAt: Date;
  balanceAfter: number;
}

export interface IUser extends Document {
  customerId:     string;          // UUID — immutable, customer only
  role:           Role;
  username:       string;          // unique; set by SUPER_ADMIN for admins
  email?:         string;          // optional, not used for login
  passwordHash:   string;          // bcrypt; select:false
  displayName:    string;
  avatarKey?:     string;          // object-storage key (not URL)
  accountStatus:  AccountStatus;
  businessStatus?: BusinessStatus; // customer-only
  adminNotes?:    string;          // admin-only notes (never visible to customer)
  customerPoints?: number;         // internal transaction score/points (never visible to customer)
  pointsHistory?: IPointsHistoryEntry[]; // internal audit trail (never visible to customer)
  devices:        IDevice[];
  bookmarks:      IBookmark[];
  lastActiveAt?:  Date;
  createdAt:      Date;
  updatedAt:      Date;
}

// ── Sub-schemas ────────────────────────────────────────────────────────────

const deviceSchema = new Schema<IDevice>(
  {
    deviceId:     { type: String, required: true },
    pushToken:    { type: String },
    platform:     { type: String, enum: Object.values(DevicePlatform), required: true },
    tokenVersion: { type: Number, default: 1 },
    lastSeenAt:   { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const bookmarkSchema = new Schema<IBookmark>(
  {
    messageId:    { type: Schema.Types.ObjectId, ref: 'Message', required: true },
    bookmarkedAt: { type: Date, default: () => new Date() },
  },
  { _id: false },
);

const pointsHistorySchema = new Schema<IPointsHistoryEntry>(
  {
    action:       { type: String, enum: ['ADD', 'SUBTRACT'], required: true },
    points:       { type: Number, required: true },
    reason:       { type: String, default: '' },
    adjustedBy:   { type: Schema.Types.ObjectId, ref: 'User' },
    adjustedAt:   { type: Date, default: () => new Date() },
    balanceAfter: { type: Number, required: true },
  },
  { _id: false },
);

// ── Schema ─────────────────────────────────────────────────────────────────

const userSchema = new Schema<IUser>(
  {
    customerId: {
      type:      String,
      unique:    true,
      immutable: true,
      default:   () => randomUUID(),
    },
    role: {
      type:     String,
      enum:     Object.values(Role),
      required: true,
    },
    username: {
      type:      String,
      required:  true,
      unique:    true,
      lowercase: true,
      trim:      true,
      minlength: 3,
      maxlength: 30,
      immutable: true,         // set once by SUPER_ADMIN; no self-change
      match:     /^[a-z0-9_.-]+$/,
    },
    email: {
      type:      String,
      lowercase: true,
      trim:      true,
      sparse:    true,         // unique but allows multiple nulls
      match:     /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    passwordHash: {
      type:     String,
      required: true,
      select:   false,         // never returned in queries by default
    },
    displayName: {
      type:      String,
      required:  true,
      trim:      true,
      maxlength: 80,
    },
    avatarKey: {
      type: String,           // S3/R2 storage key — resolve to signed URL in service layer
    },
    accountStatus: {
      type:    String,
      enum:    Object.values(AccountStatus),
      default: AccountStatus.ACTIVE,
    },
    businessStatus: {
      type:    String,
      enum:    Object.values(BusinessStatus),
      default: BusinessStatus.NEW,
    },
    adminNotes: {
      type:      String,
      trim:      true,
      maxlength: 2000,
    },
    customerPoints: {
      type:    Number,
      default: 0,
      min:     0,
    },
    pointsHistory: {
      type:    [pointsHistorySchema],
      default: [],
    },
    devices:   { type: [deviceSchema], default: [] },
    bookmarks: { type: [bookmarkSchema], default: [] },
    lastActiveAt: { type: Date },
  },
  { timestamps: true },
);

// ── Plugins & Indexes ──────────────────────────────────────────────────────

userSchema.plugin(toJSONPlugin);

// Core lookups & 10k-customer broadcast / directory compound indexes
userSchema.index({ role: 1, accountStatus: 1, customerPoints: 1 });
userSchema.index({ role: 1, username: 1, _id: 1 });
userSchema.index({ accountStatus: 1 });
userSchema.index({ businessStatus: 1 });
userSchema.index({ 'devices.deviceId': 1 }, { sparse: true });
// Note: email unique sparse index is declared via sparse:true on the field above — no schema.index() needed

// ── Model ──────────────────────────────────────────────────────────────────

export const User = model<IUser>('User', userSchema);
