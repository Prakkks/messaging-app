import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { User, type IUser } from '../../models/User.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { hashPassword, comparePassword } from '../../utils/hash.js';
import { Role } from '../../models/types/enums.js';
import type {
  UpdateOwnProfileInput,
  ChangeOwnPasswordInput,
  ListUsersDirectoryQuery,
  RegisterPushTokenInput,
} from './user.schemas.js';

const AVATAR_DIR = path.join(process.cwd(), 'uploads', 'avatars');

function extractImageBuffer(avatarString: string): Buffer {
  let base64Data = avatarString.trim();
  const match = base64Data.match(/^data:image\/[a-zA-Z0-9+.-]+;base64,(.+)$/);
  if (match && match[1]) {
    base64Data = match[1];
  }
  return Buffer.from(base64Data, 'base64');
}

async function removeAvatarFileIfLocal(avatarKey?: string): Promise<void> {
  if (avatarKey && avatarKey.startsWith('/uploads/avatars/')) {
    const filename = path.basename(avatarKey);
    const filePath = path.join(AVATAR_DIR, filename);
    const ext = path.extname(filename);
    const stem = filename.slice(0, filename.length - ext.length);
    const hdFilePath = path.join(AVATAR_DIR, `${stem}-hd${ext}`);
    await Promise.all([
      fs.promises.unlink(filePath).catch(() => {}),
      fs.promises.unlink(hdFilePath).catch(() => {}),
    ]);
  }
}

export async function getOwnProfile(userId: string, callerRole: Role): Promise<Record<string, unknown>> {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  const json = user.toJSON() as unknown as Record<string, unknown>;
  return json;
}

export async function updateOwnProfile(
  userId: string,
  input: UpdateOwnProfileInput,
  callerRole: Role,
): Promise<Record<string, unknown>> {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  const newDisplayName = (input.name ?? input.displayName)?.trim();
  if (newDisplayName) {
    user.displayName = newDisplayName;
  }

  if (input.email !== undefined) {
    const cleanEmail = input.email ? input.email.toLowerCase().trim() : undefined;
    if (cleanEmail && cleanEmail !== user.email) {
      const emailTaken = await User.findOne({ email: cleanEmail, _id: { $ne: user._id } });
      if (emailTaken) {
        throw ApiError.conflict(`Email "${cleanEmail}" is already in use`);
      }
    }
    user.email = cleanEmail;
  }

  if (input.avatarKey !== undefined) {
    if (input.avatarKey === null || input.avatarKey.trim() === '') {
      await removeAvatarFileIfLocal(user.avatarKey);
      user.avatarKey = undefined;
    } else {
      user.avatarKey = input.avatarKey.trim();
    }
  }

  // Strictly protected fields: role, customerId, accountStatus, password cannot be changed here
  await user.save();

  const json = user.toJSON() as unknown as Record<string, unknown>;
  return json;
}

export async function updateOwnAvatar(
  userId: string,
  avatar: string,
  callerRole: Role,
): Promise<Record<string, unknown>> {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  const rawBuffer = extractImageBuffer(avatar);
  if (!rawBuffer || rawBuffer.length === 0) {
    throw ApiError.badRequest('Invalid image data provided');
  }

  // Generate lightweight 160x160 avatar for lists/badges + 960x960 HD version for zoom preview
  let optimizedBuffer: Buffer;
  let hdBuffer: Buffer;
  try {
    const img = sharp(rawBuffer);
    const meta = await img.metadata();

    let rotateAngle: number | undefined;
    if (meta.orientation) {
      if (meta.orientation === 3) rotateAngle = 180;
      else if (meta.orientation === 6) rotateAngle = 90;
      else if (meta.orientation === 8) rotateAngle = 270;
    }

    const buildPipeline = () => {
      let p = sharp(rawBuffer);
      if (rotateAngle !== undefined) {
        p = p.rotate(rotateAngle);
      } else if (meta.orientation && meta.orientation !== 2) {
        p = p.rotate();
      }
      return p;
    };

    [optimizedBuffer, hdBuffer] = await Promise.all([
      buildPipeline()
        .resize(320, 320, { fit: 'cover', position: 'center' })
        .jpeg({ quality: 86, mozjpeg: true })
        .toBuffer(),
      buildPipeline()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 95, mozjpeg: true })
        .toBuffer(),
    ]);
  } catch {
    throw ApiError.badRequest('Invalid or corrupted image format. Please upload a valid JPEG, PNG, or WebP image.');
  }

  // Ensure uploads directory exists
  await fs.promises.mkdir(AVATAR_DIR, { recursive: true });

  // Clean up previous avatar file from disk if it was a local file
  await removeAvatarFileIfLocal(user.avatarKey);

  // Generate unique filename and write both standard (lightweight) and HD versions to disk
  const stamp = `${user._id.toString()}-${Date.now()}`;
  const filename = `avatar-${stamp}.jpg`;
  const hdFilename = `avatar-${stamp}-hd.jpg`;
  await Promise.all([
    fs.promises.writeFile(path.join(AVATAR_DIR, filename), optimizedBuffer),
    fs.promises.writeFile(path.join(AVATAR_DIR, hdFilename), hdBuffer),
  ]);

  // Store clean relative URL path in DB
  user.avatarKey = `/uploads/avatars/${filename}`;
  await user.save();

  const json = user.toJSON() as unknown as Record<string, unknown>;
  return json;
}

export async function deleteOwnAvatar(
  userId: string,
  callerRole: Role,
): Promise<Record<string, unknown>> {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  // Clean up avatar file from disk
  await removeAvatarFileIfLocal(user.avatarKey);

  user.avatarKey = undefined;
  await user.save();

  const json = user.toJSON() as unknown as Record<string, unknown>;
  return json;
}

export async function changeOwnPassword(
  userId: string,
  input: ChangeOwnPasswordInput,
): Promise<void> {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  const valid = await comparePassword(input.oldPassword, user.passwordHash);
  if (!valid) {
    throw ApiError.badRequest('Current password is incorrect');
  }

  if (input.oldPassword === input.newPassword) {
    throw ApiError.badRequest('New password cannot be the same as the current password');
  }

  user.passwordHash = await hashPassword(input.newPassword);
  await user.save();
}

export async function listUsersDirectory(query: ListUsersDirectoryQuery): Promise<{
  users: IUser[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  counts: {
    all: number;
    customers: number;
    admins: number;
    superadmins: number;
  };
}> {
  const pageNum = Math.max(1, Number(query.page) || 1);
  const limitNum = Math.max(1, Math.min(100, Number(query.limit) || 10));
  const { role, search, accountStatus, minPoints, maxPoints } = query;

  const filter: Record<string, any> = {};
  const andConditions: Record<string, any>[] = [];

  if (accountStatus) {
    filter.accountStatus = accountStatus;
  }

  // Handle role filtering
  if (role) {
    const r = role.toLowerCase().trim();
    if (r === 'customers' || r === 'customer') {
      filter.role = Role.CUSTOMER;
    } else if (r === 'admins' || r === 'admin') {
      filter.role = Role.ADMIN;
    } else if (r === 'superadmins' || r === 'super_admin') {
      filter.role = Role.SUPER_ADMIN;
    }
    // If 'all', do not constrain role
  }

  if (search && search.trim()) {
    const s = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    andConditions.push({
      $or: [
        { displayName: { $regex: s, $options: 'i' } },
        { username:    { $regex: s, $options: 'i' } },
        { customerId:  { $regex: s, $options: 'i' } },
        { email:       { $regex: s, $options: 'i' } },
      ],
    });
  }

  // Optional lower/upper points range filter
  if (minPoints !== undefined || maxPoints !== undefined) {
    const hasLower = minPoints !== undefined;
    const hasUpper = maxPoints !== undefined;
    const effectiveMin = hasLower ? minPoints : 0;

    if (effectiveMin === 0 && hasUpper) {
      andConditions.push({
        $or: [
          { customerPoints: { $gte: 0, $lte: maxPoints } },
          { customerPoints: { $exists: false } },
          { customerPoints: null },
        ],
      });
    } else if (effectiveMin === 0 && !hasUpper) {
      // minPoints=0 with no upper bound includes everyone (0+ or unset)
    } else {
      const rangeExpr: Record<string, number> = { $gte: effectiveMin };
      if (hasUpper) rangeExpr.$lte = maxPoints!;
      andConditions.push({ customerPoints: rangeExpr });
    }
  }

  if (andConditions.length > 0) {
    filter.$and = andConditions;
  }

  const skip = (pageNum - 1) * limitNum;

  // Base search filter without role constraint for tab counts
  const baseCountFilter: Record<string, any> = {};
  if (accountStatus) baseCountFilter.accountStatus = accountStatus;
  if (andConditions.length > 0) baseCountFilter.$and = andConditions;

  const [users, total, totalCustomers, totalAdmins, totalSuperAdmins] = await Promise.all([
    User.find(filter)
      .select('-pointsHistory -devices -bookmarks')
      .collation({ locale: 'en', strength: 2 })
      .sort({ username: 1, _id: 1 })
      .skip(skip)
      .limit(limitNum),
    User.countDocuments(filter),
    User.countDocuments({ ...baseCountFilter, role: Role.CUSTOMER }),
    User.countDocuments({ ...baseCountFilter, role: Role.ADMIN }),
    User.countDocuments({ ...baseCountFilter, role: Role.SUPER_ADMIN }),
  ]);

  return {
    users,
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum) || 1,
    counts: {
      all: totalCustomers + totalAdmins + totalSuperAdmins,
      customers: totalCustomers,
      admins: totalAdmins,
      superadmins: totalSuperAdmins,
    },
  };
}

export async function registerPushToken(
  userId: string,
  input: RegisterPushTokenInput,
): Promise<void> {
  const user = await User.findById(userId);
  if (!user) {
    throw ApiError.notFound('User not found');
  }

  // Ensure this device is disassociated from any prior account on this hardware
  await User.updateMany(
    { _id: { $ne: user._id }, 'devices.deviceId': input.deviceId },
    { $pull: { devices: { deviceId: input.deviceId } } },
  );

  const existingDeviceIndex = user.devices.findIndex((d) => d.deviceId === input.deviceId);
  if (existingDeviceIndex !== -1) {
    user.devices[existingDeviceIndex].pushToken = input.pushToken;
    user.devices[existingDeviceIndex].lastSeenAt = new Date();
  } else {
    user.devices.push({
      deviceId: input.deviceId,
      pushToken: input.pushToken,
      platform: input.platform,
      lastSeenAt: new Date(),
      tokenVersion: 1,
    });
  }

  await user.save();
}


