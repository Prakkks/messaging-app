import mongoose, { type Types } from 'mongoose';
import { User, type IUser } from '../../models/User.model.js';
import { Conversation } from '../../models/Conversation.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { hashPassword } from '../../utils/hash.js';
import { Role, AccountStatus } from '../../models/types/enums.js';
import type {
  CreateAdminInput,
  UpdateAdminInput,
  ListAdminsQuery,
} from './admin.schemas.js';

const TAG = '\x1b[35m[AdminService]\x1b[0m';

// ── Service Methods ────────────────────────────────────────────────────────

export async function createAdmin(
  input: CreateAdminInput,
  callerRole: Role,
): Promise<IUser> {
  if (callerRole !== Role.SUPER_ADMIN) {
    throw ApiError.forbidden('Only Super Admin can create Admin accounts');
  }

  const displayName = (input.name ?? input.displayName)?.trim();
  if (!displayName) {
    throw ApiError.badRequest('Admin name is required');
  }

  const username = input.username.toLowerCase().trim();

  // 1. Username uniqueness validation
  const existingUsername = await User.findOne({ username });
  if (existingUsername) {
    throw ApiError.conflict(`Username "${username}" is already taken`);
  }

  // 2. Email uniqueness validation if provided
  if (input.email) {
    const existingEmail = await User.findOne({ email: input.email.toLowerCase().trim() });
    if (existingEmail) {
      throw ApiError.conflict(`Email "${input.email}" is already registered`);
    }
  }

  // 3. Hash password
  const passwordHash = await hashPassword(input.password);

  // 4. Create admin document with forced role & status
  const admin = await User.create({
    role:          Role.ADMIN,            // Strictly backend controlled
    accountStatus: AccountStatus.ACTIVE,  // Automatically ACTIVE
    username,
    displayName,
    email:         input.email?.toLowerCase().trim(),
    passwordHash,
    avatarKey:     input.avatarKey,
  });

  console.log(`${TAG} admin created: id=${admin._id}, username=${admin.username}`);
  return admin;
}

export async function listAdmins(query: ListAdminsQuery): Promise<{
  admins: IUser[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const pageNum = Math.max(1, Number(query.page) || 1);
  const limitNum = Math.max(1, Math.min(100, Number(query.limit) || 10));
  const { search, accountStatus } = query;

  const filter: Record<string, any> = {
    role: { $in: [Role.ADMIN, Role.SUPER_ADMIN] },
  };

  if (accountStatus) {
    filter.accountStatus = accountStatus;
  }

  if (search && search.trim()) {
    // Sanitize and escape special regex characters to prevent ReDoS & regex injection
    const s = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { displayName: { $regex: s, $options: 'i' } },
      { username:    { $regex: s, $options: 'i' } },
      { email:       { $regex: s, $options: 'i' } },
    ];
  }

  const skip = (pageNum - 1) * limitNum;

  const [total, admins] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter)
      .collation({ locale: 'en', strength: 2 })
      .sort({ username: 1, _id: 1 })
      .skip(skip)
      .limit(limitNum),
  ]);

  return {
    admins,
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum) || 1,
  };
}

export async function getAdminById(id: string): Promise<IUser> {
  if (!mongoose.isValidObjectId(id)) {
    throw ApiError.badRequest(`Invalid user id "${id}"`);
  }

  const admin = await User.findOne({
    _id: id,
    role: { $in: [Role.ADMIN, Role.SUPER_ADMIN] },
  });

  if (!admin) {
    throw ApiError.notFound(`Admin "${id}" not found`);
  }

  return admin;
}

export async function updateAdmin(
  id: string,
  input: UpdateAdminInput,
  callerRole: Role,
): Promise<IUser> {
  if (callerRole !== Role.SUPER_ADMIN) {
    throw ApiError.forbidden('Only Super Admin can update other Admin accounts');
  }

  const admin = await getAdminById(id);

  const newDisplayName = (input.name ?? input.displayName)?.trim();
  if (newDisplayName) {
    admin.displayName = newDisplayName;
  }

  if (input.email !== undefined) {
    const cleanEmail = input.email ? input.email.toLowerCase().trim() : undefined;
    if (cleanEmail && cleanEmail !== admin.email) {
      const emailTaken = await User.findOne({ email: cleanEmail, _id: { $ne: admin._id } });
      if (emailTaken) {
        throw ApiError.conflict(`Email "${cleanEmail}" is already in use`);
      }
    }
    admin.email = cleanEmail;
  }

  if (input.avatarKey !== undefined) {
    admin.avatarKey = input.avatarKey;
  }

  await admin.save();
  return admin;
}

export async function updateAdminStatus(
  id: string,
  accountStatus: AccountStatus,
  callerRole: Role,
): Promise<IUser> {
  if (callerRole !== Role.SUPER_ADMIN) {
    throw ApiError.forbidden('Only Super Admin can modify account status');
  }

  const admin = await getAdminById(id);

  // SAFEGUARD: Prevent accidental deactivation of the last active Super Admin
  if (admin.role === Role.SUPER_ADMIN && accountStatus !== AccountStatus.ACTIVE) {
    const activeSuperAdminCount = await User.countDocuments({
      role: Role.SUPER_ADMIN,
      accountStatus: AccountStatus.ACTIVE,
    });

    if (activeSuperAdminCount <= 1) {
      throw ApiError.badRequest('Cannot deactivate the last active Super Administrator');
    }
  }

  admin.accountStatus = accountStatus;
  await admin.save();
  return admin;
}

export async function resetAdminPassword(
  id: string,
  newPassword: string,
  callerRole: Role,
): Promise<void> {
  if (callerRole !== Role.SUPER_ADMIN) {
    throw ApiError.forbidden('Only Super Admin can reset Admin passwords');
  }

  const admin = await getAdminById(id);
  admin.passwordHash = await hashPassword(newPassword);

  // Invalidate all active sessions for this admin
  admin.devices = [];
  await admin.save();
}

export async function deleteAdmin(
  id: string,
  callerUserId: string,
  callerRole: Role,
): Promise<void> {
  if (callerRole !== Role.SUPER_ADMIN) {
    throw ApiError.forbidden('Only Super Admin can delete Admin accounts');
  }

  // Prevent self-deletion
  if (id === callerUserId) {
    throw ApiError.badRequest('You cannot delete your own account');
  }

  const admin = await getAdminById(id);

  // SAFEGUARD: Prevent deletion of the last Super Admin
  if (admin.role === Role.SUPER_ADMIN) {
    const superAdminCount = await User.countDocuments({
      role: Role.SUPER_ADMIN,
    });

    if (superAdminCount <= 1) {
      throw ApiError.badRequest('Cannot delete the last Super Administrator');
    }
  }

  // Unassign admin from any assigned conversations
  await Conversation.updateMany(
    { assignedAdminId: admin._id },
    { $unset: { assignedAdminId: 1 } },
  );

  // Remove admin from participantIds
  await Conversation.updateMany(
    { participantIds: admin._id },
    { $pull: { participantIds: admin._id } },
  );

  // Delete user document
  await User.deleteOne({ _id: admin._id });
}


