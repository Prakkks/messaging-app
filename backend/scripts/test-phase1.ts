/**
 * test-phase1.ts
 *
 * Comprehensive integration test suite for Backend Phase 1:
 * Admin/Team and Customer Management.
 *
 * Verifies all 17 requirements specified in Section 6.
 *
 * Run with:
 *   pnpm test:phase1
 *   or: npx tsx scripts/test-phase1.ts
 */

import 'dotenv/config';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { User } from '../src/models/User.model.js';
import { Conversation } from '../src/models/Conversation.model.js';
import { Role, AccountStatus } from '../src/models/types/enums.js';
import { hashPassword } from '../src/utils/hash.js';
import { signAccessToken } from '../src/utils/jwt.js';

let server: http.Server;
let baseUrl: string;

// Test accounts
let superAdminToken: string;
let superAdminId: string;
let adminToken: string;
let adminId: string;
let customerToken: string;
let customerIdStr: string;
let customerMongoId: string;

let passedCount = 0;
let totalCount = 0;

function assert(condition: boolean, label: string) {
  totalCount++;
  if (!condition) {
    console.error(`  ❌ FAILED: ${label}`);
    throw new Error(`Assertion failed: ${label}`);
  }
  passedCount++;
  console.log(`  ✅ PASSED: ${label}`);
}

async function api(
  path: string,
  options: {
    method?: string;
    token?: string;
    body?: any;
    query?: Record<string, string>;
  } = {},
) {
  const url = new URL(`${baseUrl}${path}`);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      url.searchParams.set(k, v);
    }
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (options.token) {
    headers['Authorization'] = `Bearer ${options.token}`;
  }

  const res = await fetch(url.toString(), {
    method: options.method ?? 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const json = await res.json().catch(() => null);
  return { status: res.status, ok: res.ok, body: json };
}

async function setup() {
  console.log('🔄 Connecting to MongoDB...');
  await mongoose.connect(env.MONGODB_URI);

  // Clean up any old test users with prefix test_p1_ or CUST-MANUAL
  await User.deleteMany({ $or: [{ username: /^test_p1_/ }, { email: /^test_p1_/ }, { customerId: /^CUST-MANUAL/ }] });

  // 1. Create a dedicated test Super Admin
  const saHash = await hashPassword('SuperAdminPass123!');
  const saUser = await User.create({
    username: 'test_p1_superadmin',
    displayName: 'Test Super Admin',
    email: 'test_p1_superadmin@example.com',
    passwordHash: saHash,
    role: Role.SUPER_ADMIN,
    accountStatus: AccountStatus.ACTIVE,
  });
  superAdminId = saUser._id.toString();
  superAdminToken = signAccessToken({
    sub: superAdminId,
    role: Role.SUPER_ADMIN,
    username: saUser.username,
  });

  // Start ephemeral Express HTTP server
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (typeof addr === 'object' && addr) {
        baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
      }
      resolve();
    });
  });

  console.log(`🚀 Test server listening on ${baseUrl}`);
}

async function teardown() {
  console.log('🧹 Cleaning up test accounts...');
  await User.deleteMany({ $or: [{ username: /^test_p1_/ }, { email: /^test_p1_/ }, { customerId: /^CUST-MANUAL/ }] });
  await Conversation.deleteMany({
    customerId: { $in: [customerMongoId].filter(Boolean) },
  });

  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  await mongoose.disconnect();
}

async function runTests() {
  console.log('\n======================================================');
  console.log('🧪 RUNNING BACKEND PHASE 1 INTEGRATION TESTS');
  console.log('======================================================\n');

  // ── TEST 1: Super Admin can create Admin ─────────────────────────────────
  console.log('\n--- 1. Super Admin can create Admin ---');
  const createAdminRes = await api('/admins', {
    method: 'POST',
    token: superAdminToken,
    body: {
      name: 'Test Operations Admin',
      username: 'test_p1_admin',
      password: 'AdminPassword123!',
      email: 'test_p1_admin@example.com',
    },
  });
  assert(createAdminRes.status === 201, 'Super Admin receives 201 Created');
  assert(createAdminRes.body.data.role === 'ADMIN', 'Created account role is ADMIN');
  assert(createAdminRes.body.data.accountStatus === 'ACTIVE', 'Created account status is ACTIVE');
  assert(createAdminRes.body.data.passwordHash === undefined, 'passwordHash is not exposed');
  adminId = createAdminRes.body.data.id;
  adminToken = signAccessToken({
    sub: adminId,
    role: Role.ADMIN,
    username: 'test_p1_admin',
  });

  // ── TEST 2: Admin cannot create Admin ────────────────────────────────────
  console.log('\n--- 2. Admin cannot create Admin (403) ---');
  const adminCreateAdminRes = await api('/admins', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Rogue Admin',
      username: 'test_p1_rogue_admin',
      password: 'Password123!',
    },
  });
  assert(adminCreateAdminRes.status === 403, 'Admin attempting to create Admin gets 403 Forbidden');

  // ── TEST 3: Admin can create Customer ────────────────────────────────────
  console.log('\n--- 3. Admin can create Customer ---');
  const adminCreateCustRes = await api('/customers', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Auto ID Customer',
      password: 'CustomerPass123!',
      email: 'test_p1_cust1@example.com',
      adminNotes: 'Created by operations admin for testing.',
    },
  });
  assert(adminCreateCustRes.status === 201, 'Admin receives 201 Created for Customer');
  assert(adminCreateCustRes.body.data.role === 'CUSTOMER', 'Customer role is CUSTOMER');
  assert(adminCreateCustRes.body.data.accountStatus === 'ACTIVE', 'Customer status is ACTIVE');
  assert(typeof adminCreateCustRes.body.data.conversationId === 'string', 'Initial support conversation is provisioned');
  assert(adminCreateCustRes.body.data.customerId.startsWith('CUST-'), 'Automatic customerId generated');
  customerMongoId = adminCreateCustRes.body.data.id;
  customerIdStr = adminCreateCustRes.body.data.customerId;
  customerToken = signAccessToken({
    sub: customerMongoId,
    role: Role.CUSTOMER,
    username: adminCreateCustRes.body.data.username,
  });

  // ── TEST 4: Customer cannot create accounts ──────────────────────────────
  console.log('\n--- 4. Customer cannot create accounts (403) ---');
  const custCreateCust = await api('/customers', {
    method: 'POST',
    token: customerToken,
    body: { name: 'Unauthorized Customer', password: 'Password123!' },
  });
  assert(custCreateCust.status === 403, 'Customer cannot create Customer (403)');

  const custCreateAdmin = await api('/admins', {
    method: 'POST',
    token: customerToken,
    body: { name: 'Unauthorized Admin', username: 'test_p1_hacked', password: 'Password123!' },
  });
  assert(custCreateAdmin.status === 403, 'Customer cannot create Admin (403)');

  // ── TEST 5: Manual Customer ID works ─────────────────────────────────────
  console.log('\n--- 5. Manual Customer ID works ---');
  const manualId = `CUST-MANUAL-${Date.now()}`;
  const manualCustRes = await api('/customers', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Manual ID Customer',
      customerId: manualId,
      password: 'CustomerPass123!',
      email: 'test_p1_manual@example.com',
    },
  });
  assert(manualCustRes.status === 201, 'Manual ID customer created with 201');
  assert(manualCustRes.body.data.customerId === manualId, 'Manual customer ID was preserved exactly');

  // ── TEST 6: Automatic Customer ID generation works ──────────────────────
  console.log('\n--- 6. Automatic Customer ID generation works ---');
  assert(
    Boolean(customerIdStr && customerIdStr.length > 5),
    `Auto generated customerId "${customerIdStr}" confirmed`,
  );

  // ── TEST 7: Duplicate Customer ID is rejected ────────────────────────────
  console.log('\n--- 7. Duplicate Customer ID is rejected (409) ---');
  const dupCustRes = await api('/customers', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Duplicate ID Attempt',
      customerId: manualId, // reusing CUST-MANUAL-7788
      password: 'CustomerPass123!',
    },
  });
  assert(dupCustRes.status === 409, 'Duplicate customerId rejected with 409 Conflict');

  const dupEmailRes = await api('/customers', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Duplicate Email Attempt',
      password: 'CustomerPass123!',
      email: 'test_p1_cust1@example.com',
    },
  });
  assert(dupEmailRes.status === 409, 'Duplicate customer email rejected with 409 Conflict');
  assert(dupEmailRes.body.message.toLowerCase().includes('email'), 'Error message specifically references email');

  // ── TEST 8: Customer ID cannot be changed ────────────────────────────────
  console.log('\n--- 8. Customer ID cannot be changed ---');
  const updateCustRes = await api(`/customers/${customerMongoId}`, {
    method: 'PATCH',
    token: adminToken,
    body: {
      name: 'Renamed Customer',
      customerId: 'CUST-HACKED-999', // attempting to change customerId
    },
  });
  assert(updateCustRes.status === 200, 'Update request succeeds for permitted fields');
  assert(updateCustRes.body.data.customerId === customerIdStr, 'Customer ID remains completely unchanged');
  assert(updateCustRes.body.data.displayName === 'Renamed Customer', 'Display name was updated');

  // ── TEST 9: Customer can update permitted own profile fields ─────────────
  console.log('\n--- 9. Customer can update permitted own profile fields ---');
  const custUpdateSelf = await api('/users/me', {
    method: 'PATCH',
    token: customerToken,
    body: {
      name: 'Customer Self Updated Name',
      email: 'test_p1_self_updated@example.com',
    },
  });
  assert(custUpdateSelf.status === 200, 'Customer can update own profile (200)');
  assert(custUpdateSelf.body.data.displayName === 'Customer Self Updated Name', 'displayName updated');
  assert(custUpdateSelf.body.data.email === 'test_p1_self_updated@example.com', 'email updated');
  assert(custUpdateSelf.body.data.adminNotes === undefined, 'adminNotes is NOT returned to customer');

  // Customer can upload/update own avatar (stored in uploads/avatars, downsized with sharp)
  const sampleAvatarData = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const avatarUploadRes = await api('/users/me/avatar', {
    method: 'POST',
    token: customerToken,
    body: { avatar: sampleAvatarData },
  });
  assert(avatarUploadRes.status === 200, 'Upload own avatar returns 200');
  const uploadedPath = avatarUploadRes.body.data.avatarKey;
  assert(typeof uploadedPath === 'string' && uploadedPath.startsWith('/uploads/avatars/avatar-'), 'avatarKey saved as /uploads/avatars/ path');

  // Verify file is statically reachable via HTTP
  const rootOrigin = baseUrl.replace('/api/v1', '');
  const staticFileRes = await fetch(`${rootOrigin}${uploadedPath}`);
  assert(staticFileRes.status === 200, 'Static avatar file is served with 200 OK');
  assert(staticFileRes.headers.get('content-type')?.includes('image/jpeg') ?? false, 'Served file is image/jpeg');

  // Customer can delete own avatar (removes file from uploads and clears DB)
  const avatarDeleteRes = await api('/users/me/avatar', {
    method: 'DELETE',
    token: customerToken,
  });
  assert(avatarDeleteRes.status === 200, 'Delete own avatar returns 200');
  assert(avatarDeleteRes.body.data.avatarKey === undefined, 'avatarKey deleted from user document');

  // Verify file was unlinked from disk
  const afterDeleteFileRes = await fetch(`${rootOrigin}${uploadedPath}`);
  assert(afterDeleteFileRes.status === 404, 'Deleted avatar file is removed from disk (404 Not Found)');

  // ── TEST 10: Customer cannot update protected fields ─────────────────────
  console.log('\n--- 10. Customer cannot update protected fields ---');
  await api('/users/me', {
    method: 'PATCH',
    token: customerToken,
    body: {
      role: 'SUPER_ADMIN',
      accountStatus: 'SUSPENDED',
      customerId: 'CUST-NEW-ID',
    },
  });
  const checkSelf = await api('/users/me', { token: customerToken });
  assert(checkSelf.body.data.role === 'CUSTOMER', 'Role remains CUSTOMER');
  assert(checkSelf.body.data.accountStatus === 'ACTIVE', 'Account status remains ACTIVE');
  assert(checkSelf.body.data.customerId === customerIdStr, 'Customer ID remains unchanged');

  // ── TEST 11: Admin cannot reset Customer password (403) ──────────────────
  console.log('\n--- 11. Admin cannot reset Customer password (403) ---');
  const adminResetCustPass = await api(`/customers/${customerMongoId}/reset-password`, {
    method: 'POST',
    token: adminToken,
    body: { newPassword: 'NewCustomerPassword123!' },
  });
  assert(adminResetCustPass.status === 403, 'Admin receives 403 Forbidden on password reset');

  // ── TEST 12: Super Admin can reset Customer password (200) ───────────────
  console.log('\n--- 12. Super Admin can reset Customer password (200) ---');
  const saResetCustPass = await api(`/customers/${customerMongoId}/reset-password`, {
    method: 'POST',
    token: superAdminToken,
    body: { newPassword: 'SuperNewPassword123!' },
  });
  assert(saResetCustPass.status === 200, 'Super Admin receives 200 OK on customer password reset');

  // Verify customer can log in with new password
  const loginWithNewPass = await api('/auth/login', {
    method: 'POST',
    body: {
      username: checkSelf.body.data.username,
      password: 'SuperNewPassword123!',
      deviceId: randomUUID(),
      platform: 'ios',
    },
  });
  assert(loginWithNewPass.status === 200, 'Customer successfully logs in with the reset password');

  // ── TEST 13: Only Super Admin can manage Admin accounts ──────────────────
  console.log('\n--- 13. Only Super Admin can manage Admin accounts ---');
  // Admin tries to update another Admin -> 403
  const adminModAdmin = await api(`/admins/${adminId}`, {
    method: 'PATCH',
    token: adminToken,
    body: { name: 'Hacked Name' },
  });
  assert(adminModAdmin.status === 403, 'Admin cannot modify Admin account (403)');

  // Admin tries to reset another Admin password -> 403
  const adminResetAdmin = await api(`/admins/${adminId}/reset-password`, {
    method: 'POST',
    token: adminToken,
    body: { newPassword: 'NewAdminPass123!' },
  });
  assert(adminResetAdmin.status === 403, 'Admin cannot reset Admin password (403)');

  // Super Admin updates Admin -> 200
  const saUpdateAdmin = await api(`/admins/${adminId}`, {
    method: 'PATCH',
    token: superAdminToken,
    body: { name: 'Super Admin Approved Name' },
  });
  assert(saUpdateAdmin.status === 200, 'Super Admin can update Admin (200)');
  assert(saUpdateAdmin.body.data.displayName === 'Super Admin Approved Name', 'Admin name updated');

  // ── TEST 14: Newly created accounts are ACTIVE ───────────────────────────
  console.log('\n--- 14. Newly created accounts are ACTIVE ---');
  const getAdminCheck = await api(`/admins/${adminId}`, { token: superAdminToken });
  assert(getAdminCheck.body.data.accountStatus === 'ACTIVE', 'Admin accountStatus is ACTIVE');
  const getCustCheck = await api(`/customers/${customerMongoId}`, { token: adminToken });
  assert(getCustCheck.body.data.accountStatus === 'ACTIVE', 'Customer accountStatus is ACTIVE');

  // ── TEST 15: Inactive accounts cannot authenticate ───────────────────────
  console.log('\n--- 15. Inactive accounts cannot authenticate ---');
  // Deactivate customer
  const deactRes = await api(`/customers/${customerMongoId}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { accountStatus: 'SUSPENDED' },
  });
  assert(deactRes.status === 200, 'Customer suspended by admin (200)');

  // Attempt login with suspended account
  const suspendedLogin = await api('/auth/login', {
    method: 'POST',
    body: {
      username: checkSelf.body.data.username,
      password: 'SuperNewPassword123!',
      deviceId: randomUUID(),
      platform: 'ios',
    },
  });
  assert(suspendedLogin.status === 403, 'Suspended customer login rejected with 403 Forbidden');

  // Reactivate for subsequent checks
  await api(`/customers/${customerMongoId}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: { accountStatus: 'ACTIVE' },
  });

  // ── TEST 16: Safeguard: Deactivating the last active Super Admin ─────────
  console.log('\n--- 16. Safeguard: Deactivating the last active Super Admin ---');
  // Temporarily set any other active Super Admins to SUSPENDED so superAdminId is the sole active SA
  const otherSuperAdmins = await User.find({
    role: Role.SUPER_ADMIN,
    accountStatus: AccountStatus.ACTIVE,
    _id: { $ne: superAdminId },
  });

  if (otherSuperAdmins.length > 0) {
    await User.updateMany(
      { _id: { $in: otherSuperAdmins.map((u) => u._id) } },
      { $set: { accountStatus: AccountStatus.SUSPENDED } },
    );
  }

  const deactSaRes = await api(`/admins/${superAdminId}/status`, {
    method: 'PATCH',
    token: superAdminToken,
    body: { accountStatus: 'DEACTIVATED' },
  });
  assert(
    deactSaRes.status === 400,
    'Deactivating the last active Super Admin rejected with 400 Bad Request',
  );

  // Restore other super admins
  if (otherSuperAdmins.length > 0) {
    await User.updateMany(
      { _id: { $in: otherSuperAdmins.map((u) => u._id) } },
      { $set: { accountStatus: AccountStatus.ACTIVE } },
    );
  }

  // ── TEST 17: Password hashes are never returned ──────────────────────────
  console.log('\n--- 17. Password hashes are never returned ---');
  const listCustRes = await api('/customers', { token: adminToken });
  const custItems = listCustRes.body.data.customers;
  const noHashInCusts = custItems.every((c: any) => c.passwordHash === undefined && c.password === undefined);
  assert(noHashInCusts, 'No passwordHash in list customers');

  const listAdminRes = await api('/admins', { token: superAdminToken });
  const adminItems = listAdminRes.body.data.admins;
  const noHashInAdmins = adminItems.every((a: any) => a.passwordHash === undefined && a.password === undefined);
  assert(noHashInAdmins, 'No passwordHash in list admins');

  const selfProfile = await api('/users/me', { token: adminToken });
  assert(
    selfProfile.body.data.passwordHash === undefined && selfProfile.body.data.password === undefined,
    'No passwordHash in get own profile',
  );

  // ── TEST 18: App Init API for all roles ──────────────────────────────────
  console.log('\n--- 18. App Init API for Customer, Admin, and Super Admin ---');
  const custInitRes = await api('/app/init', { token: customerToken });
  assert(custInitRes.status === 200, 'Customer GET /app/init returns 200');
  assert(custInitRes.body.data.user.role === Role.CUSTOMER, 'Customer init returns role CUSTOMER');
  assert(custInitRes.body.data.navigation.defaultRoute === '/(customer)/home', 'Customer default route is /(customer)/home');
  assert(custInitRes.body.data.navigation.tabs.length === 2, 'Customer has 2 tabs');
  assert(custInitRes.body.data.roleContext.conversationId !== undefined, 'Customer roleContext has conversationId');

  const adminInitRes = await api('/app/init', { token: adminToken });
  assert(adminInitRes.status === 200, 'Admin GET /app/init returns 200');
  assert(adminInitRes.body.data.user.role === Role.ADMIN, 'Admin init returns role ADMIN');
  assert(adminInitRes.body.data.navigation.defaultRoute === '/(admin)/inbox', 'Admin default route is /(admin)/inbox');
  assert(adminInitRes.body.data.navigation.tabs.length === 4, 'Admin has 4 tabs');
  assert(adminInitRes.body.data.roleContext.assignedConversationsCount !== undefined, 'Admin roleContext has assignedConversationsCount');

  const saInitRes = await api('/app/init', { token: superAdminToken });
  assert(saInitRes.status === 200, 'Super Admin GET /app/init returns 200');
  assert(saInitRes.body.data.user.role === Role.SUPER_ADMIN, 'Super Admin init returns role SUPER_ADMIN');
  assert(saInitRes.body.data.navigation.defaultRoute === '/(super-admin)/overview', 'Super Admin default route is /(super-admin)/overview');
  assert(saInitRes.body.data.navigation.tabs.length === 4, 'Super Admin has 4 tabs');
  assert(saInitRes.body.data.roleContext.totalCustomers !== undefined, 'Super Admin roleContext has totalCustomers');
  assert(saInitRes.body.data.roleContext.privileges.includes('DELETE_ACCOUNTS'), 'Super Admin privileges include DELETE_ACCOUNTS');

  // ── TEST 19: Account Deletion (Super Admin only & Safeguards) ─────────────
  console.log('\n--- 19. Account Deletion APIs ---');
  // Create a customer specifically to delete
  const createCustToDelete = await api('/customers', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'To Be Deleted Customer',
      password: 'DeletePassword123!',
    },
  });
  const deleteCustId = createCustToDelete.body.data.id;

  // Admin cannot delete customer
  const adminDelCust = await api(`/customers/${deleteCustId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert(adminDelCust.status === 403, 'Admin cannot delete customer (403)');

  // Super Admin can delete customer
  const saDelCust = await api(`/customers/${deleteCustId}`, {
    method: 'DELETE',
    token: superAdminToken,
  });
  assert(saDelCust.status === 200, 'Super Admin deletes customer successfully (200)');

  // Verify deleted customer is gone
  const getDeletedCust = await api(`/customers/${deleteCustId}`, { token: adminToken });
  assert(getDeletedCust.status === 404, 'Deleted customer is 404 Not Found');

  // Create an admin specifically to delete
  const createAdminToDelete = await api('/admins', {
    method: 'POST',
    token: superAdminToken,
    body: {
      name: 'To Be Deleted Admin',
      username: 'test_p1_tobedeleted',
      password: 'DeletePassword123!',
    },
  });
  const deleteAdminId = createAdminToDelete.body.data.id;

  // Admin cannot delete admin
  const adminDelAdmin = await api(`/admins/${deleteAdminId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert(adminDelAdmin.status === 403, 'Admin cannot delete admin (403)');

  // Super Admin cannot delete self
  const saDelSelf = await api(`/admins/${superAdminId}`, {
    method: 'DELETE',
    token: superAdminToken,
  });
  assert(saDelSelf.status === 400, 'Super Admin cannot delete self (400)');

  // Super Admin can delete admin
  const saDelAdmin = await api(`/admins/${deleteAdminId}`, {
    method: 'DELETE',
    token: superAdminToken,
  });
  assert(saDelAdmin.status === 200, 'Super Admin deletes admin successfully (200)');

  // Verify deleted admin is gone
  const getDeletedAdmin = await api(`/admins/${deleteAdminId}`, { token: superAdminToken });
  assert(getDeletedAdmin.status === 404, 'Deleted admin is 404 Not Found');

  console.log('\n--- 20. Token Rotation, Replay Attack Detection & Live Session Invalidation ---');

  // 1. Create a dedicated customer for session tests
  const sessionCustUsername = `test_p1_session_${Date.now()}`;
  const createCustRes = await api('/customers', {
    method: 'POST',
    token: superAdminToken,
    body: {
      name: 'Session Security User',
      username: sessionCustUsername,
      password: 'SecurePassword123!',
      email: `${sessionCustUsername}@example.com`,
    },
  });
  assert(createCustRes.status === 201, 'Created dedicated session test customer (201)');
  const sessionCustId = createCustRes.body.data.customerId;
  const sessionCustMongoId = createCustRes.body.data.id;

  // 2. Login to obtain access and refresh tokens
  const loginDeviceId = randomUUID();
  const loginRes = await api('/auth/login', {
    method: 'POST',
    body: {
      username: sessionCustId,
      password: 'SecurePassword123!',
      deviceId: loginDeviceId,
      platform: 'ios',
    },
  });
  assert(loginRes.status === 200, 'Session test user logged in (200)');
  const initialAccessToken = loginRes.body.data.accessToken;
  const initialRefreshToken = loginRes.body.data.refreshToken;
  assert(Boolean(initialAccessToken && initialRefreshToken), 'Both access and refresh tokens issued');

  // 3. Verify access token works on protected route
  const meBeforeRefresh = await api('/users/me', { token: initialAccessToken });
  assert(meBeforeRefresh.status === 200, 'Initial access token validates against /users/me (200)');

  // 4. Refresh token rotation (RTR)
  const refreshRes1 = await api('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: initialRefreshToken },
  });
  assert(refreshRes1.status === 200, 'Token refreshed successfully via /auth/refresh (200)');
  const rotatedAccessToken = refreshRes1.body.data.accessToken;
  const rotatedRefreshToken = refreshRes1.body.data.refreshToken;
  assert(rotatedRefreshToken !== initialRefreshToken, 'Rotated refresh token is distinct from initial token');

  // 5. Verify rotated access token works
  const meAfterRefresh = await api('/users/me', { token: rotatedAccessToken });
  assert(meAfterRefresh.status === 200, 'Rotated access token validates against /users/me (200)');

  // 6. Token replay attack detection: Re-using initial (now invalidated) refresh token must fail with 401
  const replayRes = await api('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: initialRefreshToken },
  });
  assert(replayRes.status === 401, 'Replay attack with old refresh token rejected with 401 Unauthorized');

  // 7. Replay attack should have revoked the device session, so rotated token also fails
  const postReplayRefresh = await api('/auth/refresh', {
    method: 'POST',
    body: { refreshToken: rotatedRefreshToken },
  });
  assert(postReplayRefresh.status === 401, 'Device session revoked after replay attack; subsequent refresh rejected with 401');

  // 8. Re-authenticate to test live suspension check in requireAuth
  const reLoginRes = await api('/auth/login', {
    method: 'POST',
    body: {
      username: sessionCustId,
      password: 'SecurePassword123!',
      deviceId: loginDeviceId,
      platform: 'ios',
    },
  });
  assert(reLoginRes.status === 200, 'Re-login succeeds after device revocation (200)');
  const liveToken = reLoginRes.body.data.accessToken;

  // Active call works
  const checkLive = await api('/users/me', { token: liveToken });
  assert(checkLive.status === 200, 'Active user request succeeds (200)');

  // Suspend the user via Admin API
  const suspendCustRes = await api(`/customers/${sessionCustMongoId}/status`, {
    method: 'PATCH',
    token: superAdminToken,
    body: { accountStatus: 'SUSPENDED' },
  });
  assert(suspendCustRes.status === 200, 'Customer suspended by Admin (200)');

  // Immediately call protected endpoint with the existing unexpired access token
  const callWhileSuspended = await api('/users/me', { token: liveToken });
  assert(callWhileSuspended.status === 403, 'Existing access token immediately rejected with 403 Forbidden upon suspension (Centralized Auth Validation)');

  console.log('\n======================================================');
  console.log(`🎉 ALL ${passedCount}/${totalCount} INTEGRATION TESTS PASSED SUCCESSFULLY!`);
  console.log('======================================================\n');
}


async function main() {
  try {
    await setup();
    await runTests();
  } catch (err) {
    console.error('\n❌ Test suite failed with error:', err);
    process.exit(1);
  } finally {
    await teardown();
  }
}

main();
