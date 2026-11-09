/**
 * test-conversations.ts
 * ─────────────────────────────────────────────────────────────────────────────
 * Integration test suite for 1-on-1 conversations, messaging, reverse pagination,
 * idempotency, read receipts, and push token registration.
 */

import 'dotenv/config';
import http from 'node:http';
import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { initSocketServer } from '../src/realtime/socket.server.js';
import { User } from '../src/models/User.model.js';
import { Conversation } from '../src/models/Conversation.model.js';
import { Message } from '../src/models/Message.model.js';
import { Role, AccountStatus, ConversationType, DevicePlatform, MessageType } from '../src/models/types/enums.js';
import { hashPassword } from '../src/utils/hash.js';
import { signAccessToken } from '../src/utils/jwt.js';

let server: http.Server;
let baseUrl: string;

let superAdminToken: string;
let superAdminId: string;
let customer1Token: string;
let customer1Id: string;
let customer2Token: string;
let customer2Id: string;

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
  body?: unknown,
  token?: string,
): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const json = await res.json().catch(() => null);
  return { status: res.status, body: json };
}

async function setup() {
  await mongoose.connect(env.MONGODB_URI);

  const app = createApp();
  server = http.createServer(app);
  initSocketServer(server);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
      resolve();
    });
  });

  const pwd = await hashPassword('Password123!');

  // Clean test fixtures
  await User.deleteMany({ username: { $in: ['conv_superadmin', 'conv_cust1', 'conv_cust2'] } });

  // 1. Super Admin
  const sa = await User.create({
    role: Role.SUPER_ADMIN,
    username: 'conv_superadmin',
    displayName: 'Super Admin',
    passwordHash: pwd,
    accountStatus: AccountStatus.ACTIVE,
  });
  superAdminId = sa._id.toString();
  superAdminToken = signAccessToken({ sub: superAdminId, role: Role.SUPER_ADMIN, username: sa.username });

  // 2. Customer 1
  const c1 = await User.create({
    role: Role.CUSTOMER,
    customerId: randomUUID(),
    username: 'conv_cust1',
    displayName: 'Customer One',
    passwordHash: pwd,
    accountStatus: AccountStatus.ACTIVE,
  });
  customer1Id = c1._id.toString();
  customer1Token = signAccessToken({ sub: customer1Id, role: Role.CUSTOMER, username: c1.username });

  // 3. Customer 2
  const c2 = await User.create({
    role: Role.CUSTOMER,
    customerId: randomUUID(),
    username: 'conv_cust2',
    displayName: 'Customer Two',
    passwordHash: pwd,
    accountStatus: AccountStatus.ACTIVE,
  });
  customer2Id = c2._id.toString();
  customer2Token = signAccessToken({ sub: customer2Id, role: Role.CUSTOMER, username: c2.username });

  // Clean old test conversations
  await Conversation.deleteMany({ customerId: { $in: [c1._id, c2._id] } });
}

async function cleanup() {
  if (server) {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  await mongoose.disconnect();
}

async function runTests() {
  console.log('\n🚀 Starting Conversation & Messaging Integration Tests...\n');

  let convId: string = '';

  // ── Test 1: Customer fetches active support conversation ───────────────────
  console.log('📌 Test 1: Customer fetches or creates active support thread');
  {
    const res = await request('GET', '/conversations/active', undefined, customer1Token);
    assert(res.status === 200, 'GET /conversations/active returns 200 OK');
    assert(res.body.data.type === ConversationType.CUSTOMER_SUPPORT, 'Conversation is CUSTOMER_SUPPORT');
    assert(res.body.data.customerId.username === 'conv_cust1', 'Conversation belongs to conv_cust1');
    convId = res.body.data.id || res.body.data._id;
    assert(Boolean(convId), 'Conversation ID exists');
  }

  // ── Test 2: Idempotent Single Thread Retrieval ─────────────────────────────
  console.log('\n📌 Test 2: Multiple calls to /conversations/active return the SAME conversation');
  {
    const res = await request('GET', '/conversations/active', undefined, customer1Token);
    const secondId = res.body.data.id || res.body.data._id;
    assert(secondId === convId, 'Second call returns exact same conversation ID');
  }

  // ── Test 3: Customer sends message with idempotency key ────────────────────
  console.log('\n📌 Test 3: Customer sends a message & verifies unreadByAdmin counter');
  const key1 = randomUUID();
  {
    const res = await request(
      'POST',
      `/conversations/${convId}/messages`,
      { content: 'Hello support, I need help with my service.', idempotencyKey: key1 },
      customer1Token,
    );
    assert(res.status === 201, 'POST /messages returns 201 Created');
    assert(res.body.data.content === 'Hello support, I need help with my service.', 'Message text matches');
    assert(res.body.data.senderId.username === 'conv_cust1', 'Sender username is conv_cust1');

    // Verify unreadByAdmin in admin inbox
    const inboxRes = await request('GET', '/conversations', undefined, superAdminToken);
    const target = inboxRes.body.data.conversations.find((c: any) => (c.id || c._id) === convId);
    assert(target.unreadByAdmin === 1, 'unreadByAdmin is incremented to 1 in admin inbox');

    // Admin opens conversation -> resets unreadByAdmin to 0
    const convRes = await request('GET', `/conversations/${convId}`, undefined, superAdminToken);
    assert(convRes.body.data.unreadByAdmin === 0, 'Opening conversation marks it read and resets unreadByAdmin to 0');
  }

  // ── Test 4: Idempotency deduplication check ────────────────────────────────
  console.log('\n📌 Test 4: Re-sending message with same idempotencyKey returns existing without duplication');
  {
    const res = await request(
      'POST',
      `/conversations/${convId}/messages`,
      { content: 'Hello support, I need help with my service.', idempotencyKey: key1 },
      customer1Token,
    );
    assert(res.status === 200 || res.status === 201, 'Returns success on duplicate key');

    // Verify message count is still 1
    const listRes = await request('GET', `/conversations/${convId}/messages`, undefined, customer1Token);
    assert(listRes.body.data.messages.length === 1, 'Exactly 1 message exists (no duplicate inserted)');
  }

  // ── Test 5: Admin replies & unreadByCustomer counter ───────────────────────
  console.log('\n📌 Test 5: Admin replies to message & verifies unreadByCustomer counter');
  {
    const res = await request(
      'POST',
      `/conversations/${convId}/messages`,
      { content: 'Hi there, we are reviewing your ticket right now.', idempotencyKey: randomUUID() },
      superAdminToken,
    );
    assert(res.status === 201, 'Admin reply returns 201 Created');

    // Check conversation unreadByCustomer directly in DB before customer opens it
    const dbConv = await Conversation.findById(convId);
    assert(dbConv?.unreadByCustomer === 1, 'unreadByCustomer is incremented to 1');

    // When customer opens conversation, unreadByCustomer resets to 0
    const openRes = await request('GET', `/conversations/${convId}`, undefined, customer1Token);
    assert(openRes.body.data.unreadByCustomer === 0, 'Customer opening conversation resets unreadByCustomer to 0');
  }

  // ── Test 6: Reverse Pagination (Chronological return from 20-item batches) ─
  console.log('\n📌 Test 6: Reverse Pagination (25 messages seeded, 20-item batches)');
  {
    // Seed 23 more messages (total = 25)
    for (let i = 1; i <= 23; i++) {
      await Message.create({
        conversationId: new mongoose.Types.ObjectId(convId),
        senderId: new mongoose.Types.ObjectId(customer1Id),
        senderRole: Role.CUSTOMER,
        type: MessageType.TEXT,
        content: `Test batch message #${i}`,
        idempotencyKey: randomUUID(),
      });
    }

    // Fetch page 1 (limit 20)
    const page1Res = await request('GET', `/conversations/${convId}/messages?page=1&limit=20`, undefined, customer1Token);
    assert(page1Res.status === 200, 'Page 1 returns 200 OK');
    assert(page1Res.body.data.messages.length === 20, 'Page 1 contains exactly 20 messages');
    assert(page1Res.body.data.hasMoreEarlier === true, 'hasMoreEarlier is TRUE for page 1');

    // Verify chronological order: first message in page 1 is earlier than last message
    const firstMsg = page1Res.body.data.messages[0];
    const lastMsg = page1Res.body.data.messages[19];
    assert(new Date(firstMsg.createdAt) <= new Date(lastMsg.createdAt), 'Messages are in chronological ascending order');

    // Fetch page 2 (remaining 5 messages)
    const page2Res = await request('GET', `/conversations/${convId}/messages?page=2&limit=20`, undefined, customer1Token);
    assert(page2Res.body.data.messages.length === 5, 'Page 2 contains remaining 5 messages');
    assert(page2Res.body.data.hasMoreEarlier === false, 'hasMoreEarlier is FALSE for page 2 (all messages reached)');
  }

  // ── Test 7: RBAC Access Control ────────────────────────────────────────────
  console.log('\n📌 Test 7: RBAC Access Control (Customer 2 cannot read or post to Customer 1)');
  {
    const readAttempt = await request('GET', `/conversations/${convId}`, undefined, customer2Token);
    assert(readAttempt.status === 403, 'Customer 2 GET /conversations/:id returns 403 Forbidden');

    const msgAttempt = await request(
      'POST',
      `/conversations/${convId}/messages`,
      { content: 'Intrusion attempt', idempotencyKey: randomUUID() },
      customer2Token,
    );
    assert(msgAttempt.status === 403, 'Customer 2 POST /messages returns 403 Forbidden');

    // Admin CAN access Customer 1 conversation
    const adminAccess = await request('GET', `/conversations/${convId}`, undefined, superAdminToken);
    assert(adminAccess.status === 200, 'Admin can view customer conversation');
  }

  // ── Test 8: Read Receipt & Unread Reset ─────────────────────────────────────
  console.log('\n📌 Test 8: Mark Conversation Read');
  {
    const readRes = await request('POST', `/conversations/${convId}/read`, undefined, customer1Token);
    assert(readRes.status === 200, 'POST /conversations/:id/read returns 200 OK');

    const checkConv = await request('GET', `/conversations/${convId}`, undefined, superAdminToken);
    assert(checkConv.body.data.unreadByCustomer === 0, 'unreadByCustomer was reset to 0');
  }

  // ── Test 9: Device Push Token Registration ─────────────────────────────────
  console.log('\n📌 Test 9: Device Push Token Registration');
  {
    const devicePayload = {
      deviceId: randomUUID(),
      pushToken: 'ExponentPushToken[mock-expo-device-token-12345]',
      platform: DevicePlatform.ANDROID,
    };
    const pushRes = await request('POST', '/users/me/device/push-token', devicePayload, customer1Token);
    assert(pushRes.status === 200, 'POST /users/me/device/push-token returns 200 OK');

    // Verify stored in DB
    const userDoc = await User.findById(customer1Id);
    const matchedDev = userDoc?.devices.find((d) => d.deviceId === devicePayload.deviceId);
    assert(matchedDev?.pushToken === devicePayload.pushToken, 'Device pushToken properly persisted in MongoDB');
  }

  // ── Test 10: Message Length Limits (Per Message) ───────────────────────────
  console.log('\n📌 Test 10: Message Length Limit Enforcement (> 2000 chars rejected)');
  {
    const oversizedText = 'A'.repeat(2001);
    const failRes = await request(
      'POST',
      `/conversations/${convId}/messages`,
      { content: oversizedText, idempotencyKey: randomUUID() },
      customer1Token,
    );
    assert(failRes.status === 400, 'Sending >2000 chars is rejected with 400 Bad Request');

    const validText = 'B'.repeat(2000);
    const okRes = await request(
      'POST',
      `/conversations/${convId}/messages`,
      { content: validText, idempotencyKey: randomUUID() },
      customer1Token,
    );
    assert(okRes.status === 201, 'Sending exactly 2000 chars succeeds with 201 Created');
  }

  // ── Test 11: Media Upload (Not in DB directly) & Media Message ─────────────
  console.log('\n📌 Test 11: Media Handling (Filesystem storage & metadata in MongoDB)');
  {
    const form = new FormData();
    const fakeImageBuffer = Buffer.from('fake-png-binary-data');
    form.append('file', new Blob([fakeImageBuffer], { type: 'image/png' }), 'camera-upload.png');
    form.append('type', 'IMAGE');

    const uploadRes = await fetch(`${baseUrl}/media/upload`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${customer1Token}` },
      body: form,
    });
    const uploadData: any = await uploadRes.json();
    assert(uploadRes.status === 201, 'POST /media/upload returns 201 Created');
    assert(uploadData.data.url.startsWith('/uploads/media/'), 'Media URL points to static filesystem path');
    assert(Boolean(uploadData.data.id), 'MediaAsset ID returned');

    // Post media message with mediaAssetIds
    const mediaMsgRes = await request(
      'POST',
      `/conversations/${convId}/messages`,
      {
        type: MessageType.IMAGE,
        content: 'Check out this screenshot',
        mediaAssetIds: [uploadData.data.id],
        idempotencyKey: randomUUID(),
      },
      customer1Token,
    );
    assert(mediaMsgRes.status === 201, 'POST /messages with IMAGE type returns 201 Created');
    assert(mediaMsgRes.body.data.mediaAssets.length === 1, 'Message has populated mediaAssets');
    assert(mediaMsgRes.body.data.mediaAssets[0].url.startsWith('/uploads/media/'), 'Media asset URL is populated');
  }

  console.log(`\n🎉 All tests completed: ${passedCount}/${totalCount} assertions PASSED!\n`);
}

async function main() {
  try {
    await setup();
    await runTests();
  } catch (err) {
    console.error('❌ Test suite failed:', err);
    process.exit(1);
  } finally {
    await cleanup();
  }
}

void main();

