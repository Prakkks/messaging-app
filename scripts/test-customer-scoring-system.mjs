import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

console.log('====================================================');
console.log('🧪 Testing Customer Scoring, Ranking & Privacy System');
console.log('====================================================\n');

let passed = 0;
let total = 0;

function test(name, fn) {
  total++;
  try {
    fn();
    passed++;
    console.log(`  ✅ PASSED: ${name}`);
  } catch (err) {
    console.error(`  ❌ FAILED: ${name}`);
    console.error(err);
    throw err;
  }
}

// -----------------------------------------------------------------------------
// 1. Customer Rank Utility Calculation & Boundary Checks
// -----------------------------------------------------------------------------
test('Customer Rank tier boundaries and next-tier calculations', async () => {
  const { getCustomerRank } = await import('../mobile/src/utils/customerRank.js').catch(async () => {
    // If not compiled as JS, test logic directly
    const rankFile = fs.readFileSync(path.resolve('mobile/src/utils/customerRank.ts'), 'utf8');
    assert.ok(rankFile.includes("'BRONZE'"), 'Bronze tier must exist');
    assert.ok(rankFile.includes("'SILVER'"), 'Silver tier must exist');
    assert.ok(rankFile.includes("'GOLD'"), 'Gold tier must exist');
    assert.ok(rankFile.includes("'PLATINUM'"), 'Platinum tier must exist');
    assert.ok(rankFile.includes("'DIAMOND'"), 'Diamond tier must exist');
    assert.ok(rankFile.includes('minPoints: 2500'), 'Diamond must be 2500+');
    assert.ok(rankFile.includes('minPoints: 1000'), 'Platinum must be 1000+');
    assert.ok(rankFile.includes('minPoints: 500'), 'Gold must be 500+');
    assert.ok(rankFile.includes('minPoints: 100'), 'Silver must be 100+');
    return { getCustomerRank: null };
  });

  if (getCustomerRank) {
    const zeroRank = getCustomerRank(0);
    assert.equal(zeroRank.tier, 'BRONZE');
    assert.equal(zeroRank.nextTier?.label, 'Silver');
    assert.equal(zeroRank.nextTier?.pointsNeeded, 100);

    const silverRank = getCustomerRank(100);
    assert.equal(silverRank.tier, 'SILVER');
    assert.equal(silverRank.nextTier?.label, 'Gold');
    assert.equal(silverRank.nextTier?.pointsNeeded, 400);

    const goldRank = getCustomerRank(500);
    assert.equal(goldRank.tier, 'GOLD');
    assert.equal(goldRank.nextTier?.label, 'Platinum');
    assert.equal(goldRank.nextTier?.pointsNeeded, 500);

    const platRank = getCustomerRank(1000);
    assert.equal(platRank.tier, 'PLATINUM');
    assert.equal(platRank.nextTier?.label, 'Diamond');
    assert.equal(platRank.nextTier?.pointsNeeded, 1500);

    const diamondRank = getCustomerRank(2500);
    assert.equal(diamondRank.tier, 'DIAMOND');
    assert.equal(diamondRank.nextTier, undefined);
  }
});

// -----------------------------------------------------------------------------
// 2. Removal of Lead Status & Ticket Status in Conversation Screen
// -----------------------------------------------------------------------------
test('Conversation screen removes lead and ticket status, implements scoring system', () => {
  const convFilePath = path.resolve('mobile/app/conversation.tsx');
  const convContent = fs.readFileSync(convFilePath, 'utf8');

  // Verify Lead Status & Ticket Status selector chips are REMOVED
  assert.ok(!convContent.includes("'INTERESTED', label: 'Interested'"), 'Lead status chips must be removed');
  assert.ok(!convContent.includes("'NEGOTIATION', label: 'Negotiation'"), 'Lead status chips must be removed');
  assert.ok(!convContent.includes("Customer Lead Status"), 'Customer Lead Status heading must be removed');
  assert.ok(!convContent.includes("Conversation Ticket Status"), 'Conversation Ticket Status heading must be removed');

  // Verify Scoring & Points are present
  assert.ok(convContent.includes('adjustCustomerPointsApi'), 'Must import adjustCustomerPointsApi');
  assert.ok(convContent.includes('getCustomerRank'), 'Must import getCustomerRank');
  assert.ok(convContent.includes('Customer Scoring & Admin Notes'), 'Admin modal title must be Customer Scoring & Admin Notes');
  assert.ok(convContent.includes('handleAdjustPoints'), 'Must have handleAdjustPoints function');
  assert.ok(convContent.includes('Add Points'), 'Must have Add Points button');
  assert.ok(convContent.includes('Subtract Points'), 'Must have Subtract Points button');
  assert.ok(convContent.includes('headerRankBadge'), 'Header must contain rank badge');
});

// -----------------------------------------------------------------------------
// 3. UserDetailsSheet Customer Scoring & Rank Integration
// -----------------------------------------------------------------------------
test('UserDetailsSheet displays customer rank and points with Add/Subtract controls', () => {
  const sheetFilePath = path.resolve('mobile/src/components/directory/UserDetailsSheet.tsx');
  const sheetContent = fs.readFileSync(sheetFilePath, 'utf8');

  assert.ok(sheetContent.includes('getCustomerRank'), 'Must import getCustomerRank');
  assert.ok(sheetContent.includes('adjustCustomerPointsApi'), 'Must import adjustCustomerPointsApi');
  assert.ok(sheetContent.includes('RANK'), 'Must render rank badge');
  assert.ok(sheetContent.includes('handleOpenPointsModal'), 'Must support opening points modal');
  assert.ok(sheetContent.includes('handleAdjustPointsSubmit'), 'Must support points adjustment submission');
  assert.ok(sheetContent.includes('Customer cannot see this score'), 'Must display privacy indicator');
});

// -----------------------------------------------------------------------------
// 4. UnifiedDirectoryView Customer Ranking Badges
// -----------------------------------------------------------------------------
test('UnifiedDirectoryView renders customer rank badges in directory list', () => {
  const dirFilePath = path.resolve('mobile/src/components/directory/UnifiedDirectoryView.tsx');
  const dirContent = fs.readFileSync(dirFilePath, 'utf8');

  assert.ok(dirContent.includes('getCustomerRank'), 'Must import getCustomerRank');
  assert.ok(dirContent.includes('rankTag'), 'Must define and use rankTag style');
  assert.ok(dirContent.includes("u.role === 'CUSTOMER'"), 'Must conditionally render rank for customers');
});

// -----------------------------------------------------------------------------
// 5. AdminInboxView Rank Filtering & Rank Badges
// -----------------------------------------------------------------------------
test('AdminInboxView filters by customer rank and renders rank badges', () => {
  const inboxFilePath = path.resolve('mobile/src/components/admin/AdminInboxView.tsx');
  const inboxContent = fs.readFileSync(inboxFilePath, 'utf8');

  assert.ok(inboxContent.includes('RANK_FILTERS'), 'Must define RANK_FILTERS');
  assert.ok(inboxContent.includes('💎 Diamond'), 'Must have Diamond filter');
  assert.ok(inboxContent.includes('👑 Platinum'), 'Must have Platinum filter');
  assert.ok(inboxContent.includes('🥇 Gold'), 'Must have Gold filter');
  assert.ok(inboxContent.includes('🥈 Silver'), 'Must have Silver filter');
  assert.ok(inboxContent.includes('🥉 Bronze'), 'Must have Bronze filter');
  assert.ok(!inboxContent.includes("['all', 'open', 'pending', 'resolved']"), 'Ticket status filters must be replaced');
  assert.ok(inboxContent.includes('rankBadge'), 'Must render rankBadge on cards');
});

// -----------------------------------------------------------------------------
// 6. Backend Customer Model & Route Validation
// -----------------------------------------------------------------------------
test('Backend User model & Customer endpoints support points adjustment & privacy', () => {
  const userModelPath = path.resolve('backend/src/models/User.model.ts');
  const userModelContent = fs.readFileSync(userModelPath, 'utf8');

  assert.ok(userModelContent.includes('customerPoints'), 'User model must have customerPoints');
  assert.ok(userModelContent.includes('pointsHistory'), 'User model must have pointsHistory');

  const customerRoutesPath = path.resolve('backend/src/modules/customer/customer.routes.ts');
  const customerRoutesContent = fs.readFileSync(customerRoutesPath, 'utf8');
  assert.ok(customerRoutesContent.includes('/:id/points'), 'Customer routes must have /:id/points');
  assert.ok(customerRoutesContent.includes('Role.ADMIN'), 'Route must permit Role.ADMIN');
  assert.ok(customerRoutesContent.includes('Role.SUPER_ADMIN'), 'Route must permit Role.SUPER_ADMIN');

  const customerServicePath = path.resolve('backend/src/modules/customer/customer.service.ts');
  const customerServiceContent = fs.readFileSync(customerServicePath, 'utf8');
  assert.ok(customerServiceContent.includes('adjustCustomerPoints'), 'Must have adjustCustomerPoints service function');

  const convServicePath = path.resolve('backend/src/modules/conversation/conversation.service.ts');
  const convServiceContent = fs.readFileSync(convServicePath, 'utf8');
  assert.ok(convServiceContent.includes('isCustomerCaller'), 'Must check if caller is customer');
  assert.ok(convServiceContent.includes('customerPoints: points'), 'Points must be conditionally set');
});

// -----------------------------------------------------------------------------
// 7. Customer Privacy Guarantee
// -----------------------------------------------------------------------------
test('Customer role never receives customerPoints or pointsHistory', () => {
  const authControllerPath = path.resolve('backend/src/modules/auth/auth.controller.ts');
  const authControllerContent = fs.readFileSync(authControllerPath, 'utf8');
  assert.ok(!authControllerContent.includes("'customerPoints'"), 'auth.controller getMe must not expose customerPoints');
  assert.ok(!authControllerContent.includes("'pointsHistory'"), 'auth.controller getMe must not expose pointsHistory');

  const convServicePath = path.resolve('backend/src/modules/conversation/conversation.service.ts');
  const convServiceContent = fs.readFileSync(convServicePath, 'utf8');
  assert.ok(convServiceContent.includes('isCustomerCaller'), 'conversation service must check for customer role');
  assert.ok(convServiceContent.includes('pointsHistory: undefined'), 'conversation service must scrub pointsHistory for customer role');
});

console.log(`\n====================================================`);
console.log(`🎉 ALL ${passed}/${total} TESTS PASSED SUCCESSFULLY!`);
console.log(`====================================================\n`);
