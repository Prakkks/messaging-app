import { randomUUID, randomBytes } from 'node:crypto';
import mongoose, { type Types } from 'mongoose';
import { User, type IUser } from '../../models/User.model.js';
import { Conversation } from '../../models/Conversation.model.js';
import { ApiError } from '../../utils/ApiError.js';
import { hashPassword } from '../../utils/hash.js';
import {
  Role,
  AccountStatus,
  BusinessStatus,
  ConversationType,
  ConversationStatus,
} from '../../models/types/enums.js';
import { getSocketIO } from '../../realtime/socket.server.js';
import { resolveTargetCustomerIds } from '../broadcast/broadcast.service.js';
import type {
  CreateCustomerInput,
  UpdateCustomerInput,
  AdjustCustomerPointsInput,
  BulkAdjustCustomerPointsInput,
  ListCustomersQuery,
} from './customer.schemas.js';

const TAG = '\x1b[36m[CustomerService]\x1b[0m';

/** Helper to generate a unique random Customer ID like CUST-A8F19B2C */
async function generateUniqueCustomerId(): Promise<string> {
  for (let attempts = 0; attempts < 10; attempts++) {
    const candidate = `CUST-${randomBytes(4).toString('hex').toUpperCase()}`;
    const exists = await User.findOne({ customerId: candidate });
    if (!exists) return candidate;
  }
  return `CUST-${randomUUID().slice(0, 8).toUpperCase()}`;
}

/** Helper to derive a unique username from customerId or displayName */
async function generateUniqueUsername(baseSeed: string): Promise<string> {
  const clean = baseSeed.toLowerCase().replace(/[^a-z0-9_.-]/g, '_').slice(0, 24);
  const candidate = clean.length >= 3 ? clean : `user_${clean}`;

  const exists = await User.findOne({ username: candidate });
  if (!exists) return candidate;

  // Append 4 random hex digits
  for (let i = 0; i < 10; i++) {
    const withSuffix = `${candidate.slice(0, 20)}_${randomBytes(2).toString('hex')}`;
    const taken = await User.findOne({ username: withSuffix });
    if (!taken) return withSuffix;
  }
  return `cust_${randomBytes(4).toString('hex')}`;
}

// ── Service Methods ────────────────────────────────────────────────────────

export async function createCustomer(input: CreateCustomerInput): Promise<{
  customer: IUser;
  conversationId: string;
}> {
  const displayName = (input.name ?? input.displayName)?.trim();
  if (!displayName) {
    throw ApiError.badRequest('Customer name is required');
  }

  // 1. Customer ID resolution & uniqueness validation
  let customerId = input.customerId?.trim();
  if (customerId) {
    console.log(`${TAG} createCustomer → validating manual customerId: "${customerId}"`);
    const existingId = await User.findOne({ customerId });
    if (existingId) {
      console.log(`${TAG} createCustomer → manual customerId "${customerId}" is already taken`);
      throw ApiError.conflict(`Customer ID "${customerId}" is already taken`);
    }
  } else {
    customerId = await generateUniqueCustomerId();
    console.log(`${TAG} createCustomer → generated automatic customerId: "${customerId}"`);
  }

  // 2. Username resolution & uniqueness validation
  let username = input.username?.toLowerCase().trim();
  if (username) {
    const existingUsername = await User.findOne({ username });
    if (existingUsername) {
      throw ApiError.conflict(`Username "${username}" is already taken`);
    }
  } else {
    username = await generateUniqueUsername(customerId);
  }

  // 3. Email uniqueness validation if provided
  if (input.email) {
    const existingEmail = await User.findOne({ email: input.email.toLowerCase().trim() });
    if (existingEmail) {
      throw ApiError.conflict(`Email "${input.email}" is already registered`);
    }
  }

  // 4. Hash password
  const passwordHash = await hashPassword(input.password);

  // 5. Create customer document with forced role & status
  const customer = await User.create({
    role:           Role.CUSTOMER,         // Strictly backend controlled
    accountStatus:  AccountStatus.ACTIVE,  // Automatically ACTIVE
    customerId,                            // Immutable
    username,
    displayName,
    email:          input.email?.toLowerCase().trim(),
    passwordHash,
    avatarKey:      input.avatarKey,
    businessStatus: input.businessStatus ?? BusinessStatus.NEW,
    adminNotes:     input.adminNotes?.trim(),
  });

  // 6. Automatically provision initial customer support conversation
  const conversation = await Conversation.create({
    type:       ConversationType.CUSTOMER_SUPPORT,
    customerId: customer._id,
    status:     ConversationStatus.OPEN,
  });

  console.log(`${TAG} customer created: id=${customer._id}, customerId=${customer.customerId}, conversationId=${conversation._id}`);

  return {
    customer,
    conversationId: (conversation._id as Types.ObjectId).toString(),
  };
}

export async function listCustomers(query: ListCustomersQuery): Promise<{
  customers: IUser[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const pageNum = Math.max(1, Number(query.page) || 1);
  const limitNum = Math.max(1, Math.min(100, Number(query.limit) || 10));
  const { search, accountStatus, businessStatus } = query;

  const filter: Record<string, any> = {
    role: Role.CUSTOMER,
  };

  if (accountStatus) {
    filter.accountStatus = accountStatus;
  }

  if (businessStatus) {
    filter.businessStatus = businessStatus;
  }

  if (search && search.trim()) {
    // Sanitize and escape special regex characters to prevent ReDoS & regex injection
    const s = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { displayName: { $regex: s, $options: 'i' } },
      { customerId:  { $regex: s, $options: 'i' } },
      { username:    { $regex: s, $options: 'i' } },
      { email:       { $regex: s, $options: 'i' } },
    ];
  }

  const skip = (pageNum - 1) * limitNum;

  const [total, customers] = await Promise.all([
    User.countDocuments(filter),
    User.find(filter)
      .collation({ locale: 'en', strength: 2 })
      .sort({ username: 1, _id: 1 })
      .skip(skip)
      .limit(limitNum),
  ]);

  return {
    customers,
    total,
    page: pageNum,
    limit: limitNum,
    totalPages: Math.ceil(total / limitNum) || 1,
  };
}

export async function getCustomerById(idOrCustomerId: string): Promise<IUser> {
  const cleanId = idOrCustomerId.trim();
  const cleanUsername = cleanId.replace(/^@/, '');

  let customer = null;
  if (mongoose.isValidObjectId(cleanId)) {
    customer = await User.findOne({ _id: cleanId, role: Role.CUSTOMER })
      .populate('pointsHistory.adjustedBy', 'displayName username role avatarKey');
  }

  if (!customer) {
    customer = await User.findOne({
      $or: [
        { customerId: cleanId },
        { customerId: cleanId.toUpperCase() },
        { username: cleanUsername.toLowerCase() },
      ],
      role: Role.CUSTOMER,
    }).populate('pointsHistory.adjustedBy', 'displayName username role avatarKey');
  }

  if (!customer) {
    throw ApiError.notFound(`Customer "${idOrCustomerId}" not found`);
  }
  return customer;
}

export async function updateCustomer(
  idOrCustomerId: string,
  input: UpdateCustomerInput,
): Promise<IUser> {
  const customer = await getCustomerById(idOrCustomerId);

  const newDisplayName = (input.name ?? input.displayName)?.trim();
  if (newDisplayName) {
    customer.displayName = newDisplayName;
  }

  if (input.email !== undefined) {
    const cleanEmail = input.email ? input.email.toLowerCase().trim() : undefined;
    if (cleanEmail && cleanEmail !== customer.email) {
      const emailTaken = await User.findOne({ email: cleanEmail, _id: { $ne: customer._id } });
      if (emailTaken) {
        throw ApiError.conflict(`Email "${cleanEmail}" is already in use`);
      }
    }
    customer.email = cleanEmail;
  }

  if (input.avatarKey !== undefined) {
    customer.avatarKey = input.avatarKey;
  }

  if (input.businessStatus !== undefined) {
    customer.businessStatus = input.businessStatus;
  }

  if (input.adminNotes !== undefined) {
    customer.adminNotes = input.adminNotes.trim();
  }

  await customer.save();
  return customer;
}

export async function updateCustomerStatus(
  idOrCustomerId: string,
  accountStatus: AccountStatus,
): Promise<IUser> {
  const customer = await getCustomerById(idOrCustomerId);
  customer.accountStatus = accountStatus;
  await customer.save();
  return customer;
}

export async function resetCustomerPassword(
  idOrCustomerId: string,
  newPassword: string,
  callerRole: Role,
): Promise<void> {
  // Enforce Super Admin only
  if (callerRole !== Role.SUPER_ADMIN) {
    throw ApiError.forbidden('Only Super Admin can reset customer passwords');
  }

  const customer = await getCustomerById(idOrCustomerId);
  customer.passwordHash = await hashPassword(newPassword);

  // Invalidate all active sessions for this customer
  customer.devices = [];
  await customer.save();
}

export async function deleteCustomer(
  idOrCustomerId: string,
  callerRole: Role,
): Promise<void> {
  // Enforce Super Admin only
  if (callerRole !== Role.SUPER_ADMIN) {
    throw ApiError.forbidden('Only Super Admin can delete customer accounts');
  }

  const customer = await getCustomerById(idOrCustomerId);

  // Clean up any CUSTOMER_SUPPORT conversation
  await Conversation.deleteMany({ customerId: customer._id });

  // Delete user document
  await User.deleteOne({ _id: customer._id });
}

export async function adjustCustomerPoints(
  idOrCustomerId: string,
  input: AdjustCustomerPointsInput,
  adminId: string,
): Promise<{ customerPoints: number; adjustment: any; pointsHistory?: any[] }> {
  const customer = await getCustomerById(idOrCustomerId);
  const currentPoints = customer.customerPoints || 0;

  if (input.action === 'SUBTRACT' && input.points > currentPoints) {
    throw ApiError.badRequest(
      `Cannot subtract ${input.points} points. Customer only has ${currentPoints} points.`,
    );
  }

  const delta = input.action === 'ADD' ? input.points : -input.points;
  const newBalance = currentPoints + delta;
  const adjustedAt = new Date();
  const adjustedByObjId = mongoose.isValidObjectId(adminId)
    ? new mongoose.Types.ObjectId(adminId)
    : undefined;

  const entry = {
    action: input.action,
    points: input.points,
    reason: input.reason || '',
    adjustedBy: adjustedByObjId,
    adjustedAt,
    balanceAfter: newBalance,
  };

  // Atomic conditional update using standard MongoDB $inc and $push operators:
  // Enforces customerPoints >= input.points at the DB engine level when subtracting!
  const atomicFilter: Record<string, any> = {
    _id: customer._id,
    role: Role.CUSTOMER,
    ...(input.action === 'SUBTRACT' ? { customerPoints: { $gte: input.points } } : {}),
  };

  const updatedCustomer = await User.findOneAndUpdate(
    atomicFilter,
    {
      $inc: { customerPoints: delta },
      $push: {
        pointsHistory: {
          $each: [entry],
          $position: 0,
          $slice: 100,
        },
      },
    },
    { returnDocument: 'after' },
  ).populate('pointsHistory.adjustedBy', 'displayName username role avatarKey');

  if (!updatedCustomer) {
    throw ApiError.badRequest(
      `Cannot subtract ${input.points} points. Insufficient customer points balance.`,
    );
  }

  const finalBalance = updatedCustomer.customerPoints || 0;
  const latestEntry = updatedCustomer.pointsHistory?.[0] ?? entry;

  // Real-time socket sync to user's devices and admins
  try {
    const io = getSocketIO();
    const pointsPayload = {
      customerId: customer._id.toString(),
      customerPoints: finalBalance,
      adjustment: latestEntry,
    };
    io.to(`user:${customer._id.toString()}`).emit('user:points_updated', pointsPayload);
    io.to('admins').emit('user:points_updated', pointsPayload);
  } catch {
    // Non-blocking
  }

  return {
    customerPoints: finalBalance,
    adjustment: latestEntry,
    pointsHistory: updatedCustomer.pointsHistory,
  };
}

export interface BulkPointsSkippedItem {
  id: string;
  displayName: string;
  username: string;
  currentPoints: number;
}

export interface BulkAdjustPointsResult {
  action: 'ADD' | 'SUBTRACT';
  points: number;
  negativePolicy: 'SKIP' | 'CLAMP_TO_ZERO';
  totalTargeted: number;
  updatedCount: number;
  clampedCount: number;
  skippedCount: number;
  alreadyZeroCount: number;
  skippedCustomers: BulkPointsSkippedItem[];
}

export async function bulkAdjustCustomerPoints(
  input: BulkAdjustCustomerPointsInput,
  adminId: string,
): Promise<BulkAdjustPointsResult> {
  const targetIds = await resolveTargetCustomerIds(
    {
      isAllCustomers: input.isAllCustomers,
      groupId: input.groupId,
      targetTier: input.targetTier,
      minPoints: input.minPoints,
      maxPoints: input.maxPoints,
      recipientIds: input.recipientIds,
    },
    adminId,
  );

  const validObjectIds = targetIds
    .filter((id) => mongoose.isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (validObjectIds.length === 0) {
    throw ApiError.badRequest('No valid customers matched the selected target.');
  }

  const customers = await User.find({
    _id: { $in: validObjectIds },
    role: Role.CUSTOMER,
  })
    .select('_id displayName username customerPoints')
    .lean();

  if (customers.length === 0) {
    throw ApiError.badRequest('No customers matched the selected target.');
  }

  const adjustedAt = new Date();
  const adjustedByObjId = mongoose.isValidObjectId(adminId)
    ? new mongoose.Types.ObjectId(adminId)
    : undefined;

  const CHUNK_SIZE = 200;
  let updatedCount = 0;
  let clampedCount = 0;
  let skippedCount = 0;
  let alreadyZeroCount = 0;
  const skippedCustomers: BulkPointsSkippedItem[] = [];
  const socketUpdates: Array<{ customerId: string; customerPoints: number; adjustment: any }> = [];

  for (let i = 0; i < customers.length; i += CHUNK_SIZE) {
    const chunk = customers.slice(i, i + CHUNK_SIZE);
    const bulkOps: any[] = [];
    const pendingSocketChunk: Array<{ customerId: string; customerPoints: number; adjustment: any }> = [];

    for (const c of chunk) {
      const currentPts = Math.max(0, c.customerPoints || 0);
      const cid = c._id.toString();

      if (input.action === 'ADD') {
        const newBal = currentPts + input.points;
        const entry = {
          action: 'ADD' as const,
          points: input.points,
          reason: input.reason || '',
          adjustedBy: adjustedByObjId,
          adjustedAt,
          balanceAfter: newBal,
        };
        bulkOps.push({
          updateOne: {
            filter: { _id: c._id, role: Role.CUSTOMER },
            update: {
              $inc: { customerPoints: input.points },
              $push: {
                pointsHistory: {
                  $each: [entry],
                  $position: 0,
                  $slice: 100,
                },
              },
            },
          },
        });
        pendingSocketChunk.push({ customerId: cid, customerPoints: newBal, adjustment: entry });
      } else {
        // SUBTRACT action
        if (input.negativePolicy === 'SKIP') {
          if (currentPts < input.points) {
            skippedCount += 1;
            if (currentPts === 0) alreadyZeroCount += 1;
            if (skippedCustomers.length < 50) {
              skippedCustomers.push({
                id: cid,
                displayName: c.displayName || c.username,
                username: c.username,
                currentPoints: currentPts,
              });
            }
            continue;
          }

          const newBal = currentPts - input.points;
          const entry = {
            action: 'SUBTRACT' as const,
            points: input.points,
            reason: input.reason || '',
            adjustedBy: adjustedByObjId,
            adjustedAt,
            balanceAfter: newBal,
          };
          bulkOps.push({
            updateOne: {
              filter: { _id: c._id, role: Role.CUSTOMER, customerPoints: { $gte: input.points } },
              update: {
                $inc: { customerPoints: -input.points },
                $push: {
                  pointsHistory: {
                    $each: [entry],
                    $position: 0,
                    $slice: 100,
                  },
                },
              },
            },
          });
          pendingSocketChunk.push({ customerId: cid, customerPoints: newBal, adjustment: entry });
        } else {
          // CLAMP_TO_ZERO
          if (currentPts <= 0) {
            skippedCount += 1;
            alreadyZeroCount += 1;
            if (skippedCustomers.length < 50) {
              skippedCustomers.push({
                id: cid,
                displayName: c.displayName || c.username,
                username: c.username,
                currentPoints: 0,
              });
            }
            continue;
          }

          const deduct = Math.min(input.points, currentPts);
          const newBal = currentPts - deduct;
          if (currentPts < input.points) {
            clampedCount += 1;
          }
          const entry = {
            action: 'SUBTRACT' as const,
            points: deduct,
            reason: input.reason || '',
            adjustedBy: adjustedByObjId,
            adjustedAt,
            balanceAfter: newBal,
          };
          bulkOps.push({
            updateOne: {
              filter: { _id: c._id, role: Role.CUSTOMER, customerPoints: { $gte: deduct } },
              update: {
                $inc: { customerPoints: -deduct },
                $push: {
                  pointsHistory: {
                    $each: [entry],
                    $position: 0,
                    $slice: 100,
                  },
                },
              },
            },
          });
          pendingSocketChunk.push({ customerId: cid, customerPoints: newBal, adjustment: entry });
        }
      }
    }

    if (bulkOps.length > 0) {
      const bulkRes = await User.bulkWrite(bulkOps, { ordered: false });
      const modified = bulkRes.modifiedCount ?? 0;
      updatedCount += modified;
      if (modified > 0) {
        socketUpdates.push(...pendingSocketChunk);
      }
    }
  }

  // Emit real-time points updates to admins & affected customers
  try {
    const io = getSocketIO();
    for (const payload of socketUpdates) {
      io.to(`user:${payload.customerId}`).emit('user:points_updated', payload);
      io.to('admins').emit('user:points_updated', payload);
    }
  } catch {
    // Non-blocking
  }

  return {
    action: input.action,
    points: input.points,
    negativePolicy: input.negativePolicy,
    totalTargeted: customers.length,
    updatedCount,
    clampedCount,
    skippedCount,
    alreadyZeroCount,
    skippedCustomers,
  };
}

