import type { Types } from 'mongoose';
import { User } from '../../models/User.model.js';
import { Conversation } from '../../models/Conversation.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { hashPassword, comparePassword } from '../../utils/hash.js';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  type RefreshTokenPayload,
} from '../../utils/jwt.js';
import {
  Role,
  ConversationType,
  ConversationStatus,
  AccountStatus,
  BusinessStatus,
} from '../../models/types/enums.js';
import type {
  LoginInput,
  RefreshInput,
  LogoutInput,
  CreateAdminInput,
  CreateCustomerInput,
} from './auth.schemas.js';
import type { AuthTokens, LoginResponse } from '../../types/auth.types.js';

// ── Helpers ────────────────────────────────────────────────────────────────

/** Build the token pair for a given user + device */
async function issueTokens(
  userId: Types.ObjectId,
  role: Role,
  username: string,
  deviceId: string,
  version: number,
): Promise<AuthTokens> {
  const userIdStr = userId.toString();
  const accessToken = signAccessToken({ sub: userIdStr, role, username });
  const refreshToken = signRefreshToken({ sub: userIdStr, deviceId, version });
  return { accessToken, refreshToken };
}

// ── Service Methods ────────────────────────────────────────────────────────

export async function login(input: LoginInput): Promise<LoginResponse> {
  const raw = input.username.trim();
  const user = await User.findOne({
    $or: [
      { username: raw.toLowerCase() },
      { customerId: raw.toUpperCase() },
      { customerId: raw },
    ],
  }).select('+passwordHash');

  if (!user) {
    await comparePassword('__fake__', '$2b$12$invalidhashpadding000000000000000000000000000000000000');
    throw ApiError.unauthorized('Invalid username or password');
  }

  if (user.accountStatus !== AccountStatus.ACTIVE) {
    throw ApiError.forbidden(`Account is ${user.accountStatus.toLowerCase()}`);
  }

  const valid = await comparePassword(input.password, user.passwordHash);
  if (!valid) {
    throw ApiError.unauthorized('Invalid username or password');
  }

  // Upsert device entry
  const existingDevice = user.devices.find((d) => d.deviceId === input.deviceId);
  const version = existingDevice?.tokenVersion ?? 1;

  if (existingDevice) {
    await User.updateOne(
      { _id: user._id, 'devices.deviceId': input.deviceId },
      {
        $set: {
          'devices.$.lastSeenAt': new Date(),
          'devices.$.pushToken': input.pushToken ?? null,
          'devices.$.tokenVersion': version,
          lastActiveAt: new Date(),
        },
      },
    );
  } else {
    await User.updateOne(
      { _id: user._id },
      {
        $push: {
          devices: {
            deviceId: input.deviceId,
            pushToken: input.pushToken,
            platform: input.platform,
            tokenVersion: 1,
            lastSeenAt: new Date(),
          },
        },
        $set: { lastActiveAt: new Date() },
      },
    );
  }

  const tokens = await issueTokens(
    user._id as Types.ObjectId,
    user.role,
    user.username,
    input.deviceId,
    version,
  );

  return {
    ...tokens,
    userId: (user._id as Types.ObjectId).toString(),
    role: user.role,
    username: user.username,
    displayName: user.displayName,
    customerId: user.customerId,
    accountStatus: user.accountStatus,
    avatarKey: user.avatarKey ?? undefined,
  };
}

export async function refreshTokens(input: RefreshInput): Promise<AuthTokens> {
  let payload: RefreshTokenPayload;
  try {
    payload = verifyRefreshToken(input.refreshToken);
  } catch {
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }

  const user = await User.findById(payload.sub);
  if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
    throw ApiError.unauthorized('User not found or inactive');
  }

  const device = user.devices.find((d) => d.deviceId === payload.deviceId);
  if (!device) {
    throw ApiError.unauthorized('Device not recognised — please log in again');
  }

  // Token version validation for rotation & replay attack detection
  const currentVersion = device.tokenVersion ?? 1;
  if (currentVersion !== payload.version) {
    await User.updateOne(
      { _id: user._id },
      { $pull: { devices: { deviceId: payload.deviceId } } },
    );
    throw ApiError.unauthorized('Invalid or revoked session. Please sign in again.');
  }

  const nextVersion = currentVersion + 1;

  await User.updateOne(
    { _id: user._id, 'devices.deviceId': payload.deviceId },
    {
      $set: {
        'devices.$.tokenVersion': nextVersion,
        'devices.$.lastSeenAt': new Date(),
        lastActiveAt: new Date(),
      },
    },
  );

  return issueTokens(
    user._id as Types.ObjectId,
    user.role,
    user.username,
    payload.deviceId,
    nextVersion,
  );
}

export async function logout(userId: string, input: LogoutInput, currentDeviceId?: string): Promise<void> {
  const deviceId = input.deviceId ?? currentDeviceId;
  if (!deviceId) {
    return;
  }
  await User.updateOne(
    { _id: userId },
    { $pull: { devices: { deviceId } } },
  );
}

export async function createAdmin(input: CreateAdminInput): Promise<{ userId: string }> {
  const existing = await User.findOne({ username: input.username });
  if (existing) {
    throw ApiError.conflict(`Username "${input.username}" is already taken`);
  }

  const passwordHash = await hashPassword(input.password);

  const admin = await User.create({
    role: Role.ADMIN,
    username: input.username,
    displayName: input.displayName,
    email: input.email,
    passwordHash,
    accountStatus: AccountStatus.ACTIVE,
  });

  return { userId: (admin._id as Types.ObjectId).toString() };
}

export async function createCustomer(input: CreateCustomerInput): Promise<{ userId: string; conversationId: string }> {
  const existing = await User.findOne({ username: input.username });
  if (existing) {
    throw ApiError.conflict(`Username "${input.username}" is already taken`);
  }

  const passwordHash = await hashPassword(input.password);

  const customer = await User.create({
    role: Role.CUSTOMER,
    username: input.username,
    displayName: input.displayName,
    email: input.email,
    passwordHash,
    accountStatus: AccountStatus.ACTIVE,
    businessStatus: BusinessStatus.NEW,
  });

  const conversation = await Conversation.create({
    type: ConversationType.CUSTOMER_SUPPORT,
    customerId: customer._id,
    status: ConversationStatus.OPEN,
  });

  return {
    userId: (customer._id as Types.ObjectId).toString(),
    conversationId: (conversation._id as Types.ObjectId).toString(),
  };
}
