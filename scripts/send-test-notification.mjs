/**
 * scripts/send-test-notification.mjs
 * ─────────────────────────────────────────────────────────────────────────────
 * Instant Test Notification Trigger.
 * Sends a live offer / notification to all active customers via the backend API.
 * 
 * Usage:
 *   node scripts/send-test-notification.mjs
 */

import http from 'http';

const LOGIN_PAYLOAD = JSON.stringify({
  username: process.env.ADMIN_USERNAME || 'prakriti',
  password: process.env.ADMIN_PASSWORD || 'Password123!',
  deviceId: 'cli-test-device-' + Date.now(),
});

function post(path, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: 'localhost',
        port: 3000,
        path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          ...headers,
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(data) });
          } catch {
            resolve({ status: res.statusCode, body: data });
          }
        });
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

async function main() {
  console.log('🚀 Sending Test Notification to Phone...\n');

  // 1. Authenticate as Admin/Super Admin
  console.log('1. Authenticating as Admin...');
  const loginRes = await post('/api/v1/auth/login', LOGIN_PAYLOAD).catch((e) => {
    console.error('❌ Could not connect to backend server at http://localhost:3000. Is the server running?');
    process.exit(1);
  });

  if (loginRes.status !== 200 && loginRes.status !== 201) {
    console.error('❌ Login failed:', loginRes.body);
    process.exit(1);
  }

  const accessToken = loginRes.body?.data?.tokens?.accessToken || loginRes.body?.tokens?.accessToken;
  if (!accessToken) {
    console.error('❌ Could not acquire access token from response:', loginRes.body);
    process.exit(1);
  }

  console.log('✅ Admin authenticated successfully.');

  // 2. Dispatch Live Broadcast Offer
  const offerTitle = `Special Weekend Flash Deal 🔥`;
  const promoCode = `SAVE${Math.floor(10 + Math.random() * 90)}`;
  const offerContent = `Get 30% bonus points on your next booking! Use promo code ${promoCode} when chatting with customer support.`;

  console.log(`2. Dispatching Live Campaign: "${offerTitle}" (Promo: ${promoCode})...`);

  const broadcastPayload = JSON.stringify({
    title: offerTitle,
    content: offerContent,
    channel: 'NOTIFICATION',
    isAllCustomers: true,
    actionType: 'CLAIM_OFFER',
    promoCode: promoCode,
  });

  const sendRes = await post('/api/v1/broadcasts/send', broadcastPayload, {
    Authorization: `Bearer ${accessToken}`,
  });

  if (sendRes.status !== 200 && sendRes.status !== 201) {
    console.error('❌ Broadcast failed:', sendRes.body);
    process.exit(1);
  }

  console.log('\n======================================================');
  console.log('🎉 TEST NOTIFICATION DISPATCHED SUCCESSFULLY!');
  console.log('======================================================');
  console.log(`Delivered Count: ${sendRes.body?.data?.deliveredCount ?? 1}`);
  console.log(`Promo Code:      ${promoCode}`);
  console.log('\n📱 On your phone in Expo Go:');
  console.log('  1. Look at Customer Home screen — the Bell icon now has a red badge!');
  console.log('  2. Tap the Bell icon — the Notification Hub opens with your offer.');
  console.log('  3. Tap "Claim & Chat with Support" — jumps to support chat with pre-filled message.');
  console.log('======================================================\n');
}

main().catch(console.error);

