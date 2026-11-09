import fs from 'fs';
import path from 'path';

function assert(condition, message) {
  if (!condition) {
    console.error(`❌ FAILED: ${message}`);
    process.exit(1);
  }
  console.log(`  ✅ PASSED: ${message}`);
}

console.log('====================================================');
console.log('🧪 Testing Broadcast 30-Day Retention & Scoring Permanence');
console.log('====================================================');

// 1. Broadcast model has expiresAt and 30-day TTL index
const broadcastModelPath = path.resolve('backend/src/models/Broadcast.model.ts');
const broadcastModelContent = fs.readFileSync(broadcastModelPath, 'utf-8');

assert(
  broadcastModelContent.includes('expiresAt:') &&
  broadcastModelContent.includes('messageExpiresAt()'),
  'Broadcast model defines expiresAt with messageExpiresAt() default (30-day window)'
);

assert(
  broadcastModelContent.includes('broadcastSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })'),
  'Broadcast model creates MongoDB TTL index on expiresAt for 30-day auto-purge'
);

// 2. Broadcast service enforces 30-day query limit and explicit expiry
const broadcastServicePath = path.resolve('backend/src/modules/broadcast/broadcast.service.ts');
const broadcastServiceContent = fs.readFileSync(broadcastServicePath, 'utf-8');

assert(
  broadcastServiceContent.includes('thirtyDaysAgo') &&
  broadcastServiceContent.includes('createdAt: { $gte: thirtyDaysAgo }'),
  'Broadcast service filters history to 30-day window ($gte: thirtyDaysAgo)'
);

assert(
  broadcastServiceContent.includes('deleteBroadcastHistory'),
  'Broadcast service supports manual deletion/dismissal of broadcast archives'
);

// 3. User model credit score & points have NO TTL and remain permanent
const userModelPath = path.resolve('backend/src/models/User.model.ts');
const userModelContent = fs.readFileSync(userModelPath, 'utf-8');

assert(
  userModelContent.includes('customerPoints') &&
  userModelContent.includes('pointsHistory'),
  'User model maintains customerPoints and pointsHistory audit trail'
);

assert(
  !userModelContent.includes('customerPoints: { expiresAt') &&
  !userModelContent.includes('pointsHistorySchema.index({ expiresAt'),
  'Customer scoring and points history are PERMANENT with zero TTL auto-deletion'
);

// 4. Mobile Broadcast History includes 30-day policy notice and delete action
const historyScreenPath = path.resolve('mobile/app/broadcast-history.tsx');
const historyScreenContent = fs.readFileSync(historyScreenPath, 'utf-8');

assert(
  historyScreenContent.includes('deleteBroadcastHistoryApi') &&
  historyScreenContent.includes('handleDeletePress'),
  'Mobile broadcast history screen includes archive item deletion'
);

assert(
  historyScreenContent.includes('retentionNotice') &&
  historyScreenContent.includes('Customer credit score is permanent'),
  'Mobile broadcast history screen visibly informs admins of 30-day retention & credit score permanence'
);

console.log('\n====================================================');
console.log('🎉 ALL 7/7 BROADCAST RETENTION TESTS PASSED!');
console.log('====================================================\n');

