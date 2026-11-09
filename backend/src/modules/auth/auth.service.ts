import { randomUUID as _randomUUID } from 'node:crypto'; // reserved for future use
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
import type { AuthTokens, UserProfile, LoginResponse } from '../../types/auth.types.js';

const TAG = '\x1b[34m[AuthService]\x1b[0m';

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
  console.log(`${TAG} issueTokens → userId: ${userIdStr}, role: ${role}, deviceId: ${deviceId}, tokenVersion: ${version}`);
  const accessToken  = signAccessToken({ sub: userIdStr, role, username });
  const refreshToken = signRefreshToken({ sub: userIdStr, deviceId, version });
  console.log(`${TAG} tokens issued successfully`);
  return { accessToken, refreshToken };
}

// ── Service Methods ────────────────────────────────────────────────────────

export async function login(input: LoginInput): Promise<LoginResponse> {
  console.log(`${TAG} login → looking up username: "${input.username}"`);

  const raw = input.username.trim();
  const user = await User.findOne({
    $or: [
      { username: raw.toLowerCase() },
      { customerId: raw.toUpperCase() },
      { customerId: raw },
    ],
  }).select('+passwordHash');

  if (!user) {
    console.log(`${TAG} login → user not found (timing-safe fake compare running)`);
    await comparePassword('__fake__', '$2b$12$invalidhashpadding000000000000000000000000000000000000');
    throw ApiError.unauthorized('Invalid username or password');
  }

  console.log(`${TAG} login → user found: userId=${user._id}, status=${user.accountStatus}, role=${user.role}`);

  if (user.accountStatus !== AccountStatus.ACTIVE) {
    console.log(`${TAG} login → account is not active: ${user.accountStatus}`);
    throw ApiError.forbidden(`Account is ${user.accountStatus.toLowerCase()}`);
  }

  console.log(`${TAG} login → comparing password…`);
  const valid = await comparePassword(input.password, user.passwordHash);
  if (!valid) {
    console.log(`${TAG} login → password mismatch`);
    throw ApiError.unauthorized('Invalid username or password');
  }
  console.log(`${TAG} login → password OK`);

  // Upsert device entry
  const existingDevice = user.devices.find((d) => d.deviceId === input.deviceId);
  const version = existingDevice?.tokenVersion ?? 1;

  if (existingDevice) {
    console.log(`${TAG} login → known device, updating lastSeenAt (tokenVersion: ${version})`);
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
    console.log(`${TAG} login → new device, registering (platform: ${input.platform}, tokenVersion: 1)`);
    await User.updateOne(
      { _id: user._id },
      {
        $push: {
          devices: {
            deviceId:     input.deviceId,
            pushToken:    input.pushToken,
            platform:     input.platform,
            tokenVersion: 1,
            lastSeenAt:   new Date(),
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

  console.log(`${TAG} login complete → returning profile + tokens`);
  return {
    ...tokens,
    userId:        (user._id as Types.ObjectId).toString(),
    role:          user.role,
    username:      user.username,
    displayName:   user.displayName,
    customerId:    user.customerId,
    accountStatus: user.accountStatus,
    avatarKey:     user.avatarKey ?? undefined,
  };
}

export async function refreshTokens(input: RefreshInput): Promise<AuthTokens> {
  console.log(`${TAG} refreshTokens → verifying refresh token`);
  let payload: RefreshTokenPayload;
  try {
    payload = verifyRefreshToken(input.refreshToken);
    console.log(`${TAG} refreshTokens → token valid, sub: ${payload.sub}, deviceId: ${payload.deviceId}, version: ${payload.version}`);
  } catch (e) {
    console.log(`${TAG} refreshTokens → token invalid:`, (e as Error).message);
    throw ApiError.unauthorized('Invalid or expired refresh token');
  }

  const user = await User.findById(payload.sub);
  if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
    console.log(`${TAG} refreshTokens → user not found or inactive`);
    throw ApiError.unauthorized('User not found or inactive');
  }

  const device = user.devices.find((d) => d.deviceId === payload.deviceId);
  if (!device) {
    console.log(`${TAG} refreshTokens → device not found: ${payload.deviceId}`);
    throw ApiError.unauthorized('Device not recognised — please log in again');
  }

  // Token version validation for rotation & replay attack detection
  const currentVersion = device.tokenVersion ?? 1;
  if (currentVersion !== payload.version) {
    console.warn(`${TAG} refreshTokens → token version mismatch! Expected ${currentVersion}, got ${payload.version}. Revoking device session.`);
    await User.updateOne(
      { _id: user._id },
      { $pull: { devices: { deviceId: payload.deviceId } } },
    );
    throw ApiError.unauthorized('Invalid or revoked session. Please sign in again.');
  }

  const nextVersion = currentVersion + 1;
  console.log(`${TAG} refreshTokens → rotating token to version ${nextVersion}`);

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
    console.log(`${TAG} logout → no deviceId provided, skipping device removal`);
    return;
  }
  console.log(`${TAG} logout → removing deviceId: ${deviceId} from userId: ${userId}`);
  await User.updateOne(
    { _id: userId },
    { $pull: { devices: { deviceId } } },
  );
  console.log(`${TAG} logout → device removed`);
}

export async function createAdmin(input: CreateAdminInput): Promise<{ userId: string }> {
  console.log(`${TAG} createAdmin → checking if username "${input.username}" is taken`);
  const existing = await User.findOne({ username: input.username });
  if (existing) {
    console.log(`${TAG} createAdmin → username already taken`);
    throw ApiError.conflict(`Username "${input.username}" is already taken`);
  }

  console.log(`${TAG} createAdmin → hashing password…`);
  const passwordHash = await hashPassword(input.password);

  const admin = await User.create({
    role:          Role.ADMIN,
    username:      input.username,
    displayName:   input.displayName,
    email:         input.email,
    passwordHash,
    accountStatus: AccountStatus.ACTIVE,
  });

  console.log(`${TAG} createAdmin → created admin userId: ${(admin._id as Types.ObjectId).toString()}`);
  return { userId: (admin._id as Types.ObjectId).toString() };
}

export async function createCustomer(input: CreateCustomerInput): Promise<{ userId: string; conversationId: string }> {
  console.log(`${TAG} createCustomer → checking if username "${input.username}" is taken`);
  const existing = await User.findOne({ username: input.username });
  if (existing) {
    console.log(`${TAG} createCustomer → username already taken`);
    throw ApiError.conflict(`Username "${input.username}" is already taken`);
  }

  console.log(`${TAG} createCustomer → hashing password…`);
  const passwordHash = await hashPassword(input.password);

  const customer = await User.create({
    role:           Role.CUSTOMER,
    username:       input.username,
    displayName:    input.displayName,
    email:          input.email,
    passwordHash,
    accountStatus:  AccountStatus.ACTIVE,
    businessStatus: BusinessStatus.NEW,
  });

  console.log(`${TAG} createCustomer → creating support conversation…`);
  const conversation = await Conversation.create({
    type:       ConversationType.CUSTOMER_SUPPORT,
    customerId: customer._id,
    status:     ConversationStatus.OPEN,
  });

  console.log(`${TAG} createCustomer → done. userId: ${(customer._id as Types.ObjectId).toString()}, conversationId: ${(conversation._id as Types.ObjectId).toString()}`);
  return {
    userId:         (customer._id as Types.ObjectId).toString(),
    conversationId: (conversation._id as Types.ObjectId).toString(),
  };
}
