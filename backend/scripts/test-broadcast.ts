import 'dotenv/config';
import http from 'node:http';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { User, Conversation, Message, Broadcast, BroadcastGroup, Role, AccountStatus } from '../src/models/index.js';
import { signAccessToken } from '../src/utils/jwt.js';

let server: http.Server;
let baseUrl: string;

let adminUser: any;
let adminToken: string;
let customerUser1: any;
let customerUser2: any;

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

async function request(
  method: string,
  path: string,
  token?: string,
  body?: any,
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const json = await res.json().catch(() => null);
  return { status: res.status, data: json };
}

async function run() {
  console.log('\n🚀 Starting Broadcast Feature End-to-End Test Suite...\n');

  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/company_dev';
  await mongoose.connect(uri);
  console.log('🍃 Connected to MongoDB');

  // Setup test users
  const admin = await User.findOne({ role: { $in: [Role.SUPER_ADMIN, Role.ADMIN] } });
  if (!admin) {
    throw new Error('No Admin or Super Admin found in DB. Run seed first.');
  }
  adminUser = admin;
  adminToken = signAccessToken({
    sub: adminUser._id.toString(),
    role: adminUser.role,
    username: adminUser.username,
  });

  // Find or create test customers
  let customers = await User.find({ role: Role.CUSTOMER, accountStatus: AccountStatus.ACTIVE }).limit(2);
  if (customers.length < 2) {
    const c1 = await User.create({
      username: `testcust_${Date.now()}_1`,
      displayName: 'Test Customer 1',
      passwordHash: 'dummyhash',
      role: Role.CUSTOMER,
      accountStatus: AccountStatus.ACTIVE,
    });
    const c2 = await User.create({
      username: `testcust_${Date.now()}_2`,
      displayName: 'Test Customer 2',
      passwordHash: 'dummyhash',
      role: Role.CUSTOMER,
      accountStatus: AccountStatus.ACTIVE,
    });
    customers = [c1, c2];
  }
  customerUser1 = customers[0];
  customerUser2 = customers[1];

  console.log(`👤 Using Admin: @${adminUser.username} (${adminUser.displayName})`);
  console.log(`👥 Using Customers: @${customerUser1.username}, @${customerUser2.username}\n`);

  // Start app
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
      resolve();
    });
  });
  console.log(`🌐 Test server listening on ${baseUrl}\n`);

  // ── TEST 1: GET /broadcasts/groups ──────────────────────────────────────────
  console.log('📋 Test 1: List Broadcast Groups');
  const res1 = await request('GET', '/broadcasts/groups', adminToken);
  assert(res1.status === 200, 'Status is 200 OK');
  assert(Array.isArray(res1.data?.data), 'Response data is an array');

  // ── TEST 2: POST /broadcasts/groups (Create Group) ──────────────────────────
  console.log('\n➕ Test 2: Create a Broadcast Group with Members');
  const groupPayload = {
    name: 'VIP Beta Clients',
    description: 'Exclusive priority clients for product updates',
    memberIds: [customerUser1._id.toString(), customerUser2._id.toString()],
  };
  const res2 = await request('POST', '/broadcasts/groups', adminToken, groupPayload);
  assert(res2.status === 201, 'Status is 201 Created');
  assert(res2.data?.data?.name === 'VIP Beta Clients', 'Group name matches');
  assert(res2.data?.data?.memberIds?.length === 2, 'Group has 2 members');
  const createdGroupId = res2.data.data.id || res2.data.data._id;

  // ── TEST 3: PATCH /broadcasts/groups/:id ────────────────────────────────────
  console.log('\n✏️  Test 3: Update Broadcast Group');
  const res3 = await request('PATCH', `/broadcasts/groups/${createdGroupId}`, adminToken, {
    description: 'Updated description for testing',
  });
  assert(res3.status === 200, 'Status is 200 OK');
  assert(res3.data?.data?.description === 'Updated description for testing', 'Description updated');

  // ── TEST 4: POST /broadcasts/send (Send to Broadcast Group) ─────────────────
  console.log('\n📢 Test 4: Dispatch Broadcast Message to Group');
  const sendPayload = {
    title: 'Important Beta Release 2.5',
    content: 'Hello VIP member, version 2.5 is now live! Please check your dashboard.',
    groupId: createdGroupId,
  };
  const res4 = await request('POST', '/broadcasts/send', adminToken, sendPayload);
  assert(res4.status === 200, 'Status is 200 OK');
  assert(res4.data?.data?.deliveredCount === 2, 'Delivered to both recipients in the group');
  const broadcastId = res4.data?.data?.broadcast?.id || res4.data?.data?.broadcast?._id;

  // ── TEST 5: Verify 1-on-1 Messages & Broadcast ID in DB ────────────────────
  console.log('\n🔍 Test 5: Verify Messages Created in 1-on-1 Customer Threads');
  const c1Conv = await Conversation.findOne({
    customerId: customerUser1._id,
    type: 'CUSTOMER_SUPPORT',
  });
  assert(Boolean(c1Conv), 'Customer 1 support conversation exists');

  const c1Msg = await Message.findOne({
    conversationId: c1Conv!._id,
    broadcastId: new mongoose.Types.ObjectId(broadcastId),
  });
  assert(Boolean(c1Msg), 'Broadcast message exists in Customer 1 thread');
  assert(c1Msg!.content === sendPayload.content, 'Message content matches broadcast content');

  const c2Conv = await Conversation.findOne({
    customerId: customerUser2._id,
    type: 'CUSTOMER_SUPPORT',
  });
  assert(Boolean(c2Conv), 'Customer 2 support conversation exists');

  const c2Msg = await Message.findOne({
    conversationId: c2Conv!._id,
    broadcastId: new mongoose.Types.ObjectId(broadcastId),
  });
  assert(Boolean(c2Msg), 'Broadcast message exists in Customer 2 thread');

  // ── TEST 6: GET /broadcasts/history ─────────────────────────────────────────
  console.log('\n📜 Test 6: Verify Sent Broadcast in History Log');
  const res6 = await request('GET', '/broadcasts/history', adminToken);
  assert(res6.status === 200, 'Status is 200 OK');
  const sentBc = res6.data?.data?.find((b: any) => (b.id || b._id) === broadcastId);
  assert(Boolean(sentBc), 'Broadcast appears in history log');
  assert(sentBc.title === sendPayload.title, 'History title matches');
  assert(sentBc.status === 'SENT', 'History status is SENT');
  assert(sentBc.recipientCount === 2, 'Recipient count is 2');

  // ── TEST 7: POST /broadcasts/send with isAllCustomers ───────────────────────
  console.log('\n🌐 Test 7: Send Broadcast to All Active Customers');
  const res7 = await request('POST', '/broadcasts/send', adminToken, {
    title: 'Platform Maintenance Notice',
    content: 'Scheduled maintenance tonight from 2 AM to 3 AM UTC.',
    isAllCustomers: true,
  });
  assert(res7.status === 200, 'Status is 200 OK');
  assert(res7.data?.data?.deliveredCount >= 2, 'Delivered to all active customers');

  // ── TEST 8: DELETE /broadcasts/groups/:id ───────────────────────────────────
  console.log('\n🗑️  Test 8: Delete Broadcast Group');
  const res8 = await request('DELETE', `/broadcasts/groups/${createdGroupId}`, adminToken);
  assert(res8.status === 200, 'Status is 200 OK');
  const deletedGroup = await BroadcastGroup.findById(createdGroupId);
  assert(deletedGroup === null, 'Group was successfully deleted from DB');

  // ── CLEANUP & TEARDOWN ──────────────────────────────────────────────────────
  // Clean up test broadcast records so DB stays tidy
  await Broadcast.deleteMany({ title: { $in: ['Important Beta Release 2.5', 'Platform Maintenance Notice'] } });
  await Message.deleteMany({ content: { $in: [sendPayload.content, 'Scheduled maintenance tonight from 2 AM to 3 AM UTC.'] } });

  console.log('\n🎉 ALL TESTS PASSED SUCCESSFULLY!');
  console.log(`Results: ${passedCount}/${totalCount} assertions passed (100%)\n`);

  server.close();
  await mongoose.disconnect();
}

run().catch(async (err) => {
  console.error('\n❌ Test execution failed:', err);
  if (server) server.close();
  await mongoose.disconnect();
  process.exit(1);
});

