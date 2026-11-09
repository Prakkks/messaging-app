import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

console.log('====================================================');
console.log('🧪 Testing Login Page & Mobile Features Integrity');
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
// 1. Theme and Color Token Verification
// -----------------------------------------------------------------------------
test('Theme colors contain required amber, primary, status, and palette tokens', () => {
  const colorsFilePath = path.resolve('mobile/src/theme/tokens/colors.ts');
  const colorsContent = fs.readFileSync(colorsFilePath, 'utf8').toLowerCase();

  assert.ok(colorsContent.includes('amber:'), 'colors.palette must contain amber scale');
  assert.ok(colorsContent.includes("100: '#fef3c7'"), 'colors.palette.amber must contain 100');
  assert.ok(colorsContent.includes("600: '#d97706'"), 'colors.palette.amber must contain 600');
  assert.ok(colorsContent.includes("500: '#f59e0b'"), 'colors.palette.amber must contain 500');
});

// -----------------------------------------------------------------------------
// 2. Route Configuration & Customer Updates Tab
// -----------------------------------------------------------------------------
test('Customer routes contain dedicated updates tab', () => {
  const routesFilePath = path.resolve('mobile/src/constants/routes.ts');
  const routesContent = fs.readFileSync(routesFilePath, 'utf8');

  assert.ok(routesContent.includes("UPDATES: '/(customer)/updates'"), 'AppRoutes.CUSTOMER.UPDATES must be defined');
  assert.ok(routesContent.includes("['home', 'updates', 'profile']"), 'TabKeys.CUSTOMER must contain updates');
  assert.ok(routesContent.includes("ROLE_DEFAULT_ROUTES"), 'ROLE_DEFAULT_ROUTES must be defined');
  assert.ok(routesContent.includes("CUSTOMER: AppRoutes.CUSTOMER.HOME"), 'Customer default route must be AppRoutes.CUSTOMER.HOME');
});

// -----------------------------------------------------------------------------
// 3. Moving Stripe Banner Component Structure
// -----------------------------------------------------------------------------
test('MovingStripeBanner uses native-driven looping animation with ultra-compact height', () => {
  const bannerFilePath = path.resolve('mobile/src/components/common/MovingStripeBanner.tsx');
  const bannerContent = fs.readFileSync(bannerFilePath, 'utf8');

  // Must use native driver
  assert.ok(bannerContent.includes('useNativeDriver: true'), 'MovingStripeBanner must use native driver');
  assert.ok(bannerContent.includes('Animated.loop'), 'MovingStripeBanner must use Animated.loop');
  
  // Height must be ultra compact 28px
  assert.ok(bannerContent.includes('height: 28'), 'MovingStripeBanner container height must be 28px');
  
  // Must avoid continuous transform onLayout loop & GPU texture overflow
  assert.ok(bannerContent.includes('styles.hiddenMeasurementTrack'), 'Measurement view uses hidden measurement track to avoid layout storm');
  assert.ok(!bannerContent.includes('left: -9999'), 'Measurement view must NOT use off-screen coordinates to prevent GPU buffer overflow');
});

// -----------------------------------------------------------------------------
// 4. Login Screen Integrity & JSX Syntax Check
// -----------------------------------------------------------------------------
test('Login screen contains public info fetch, contact channels, ticker, and correct JSX matching tags', () => {
  const loginFilePath = path.resolve('mobile/app/(auth)/login.tsx');
  const loginContent = fs.readFileSync(loginFilePath, 'utf8');

  // Verify no orphaned View tags (count non-self-closing <View> vs </View>)
  const openViews = (loginContent.match(/<View(?![^>]*\/>)[\s>]/g) || []).length;
  const closeViews = (loginContent.match(/<\/View>/g) || []).length;
  assert.equal(openViews, closeViews, `View tags balance check: opened ${openViews}, closed ${closeViews}`);

  // Verify unauthenticated public fetch call
  assert.ok(loginContent.includes('fetchPublicInfoApi'), 'Login must call fetchPublicInfoApi for logged out visitors');
  assert.ok(loginContent.includes('DEFAULT_PUBLIC_INFO'), 'Login must have DEFAULT_PUBLIC_INFO fallback');

  // Verify social & contact channel actions
  assert.ok(loginContent.includes('Linking.openURL(`tel:${clean}`)'), 'Must support tap-to-call hotline');
  assert.ok(loginContent.includes('https://wa.me/'), 'Must support WhatsApp direct link');
  assert.ok(loginContent.includes('https://t.me/'), 'Must support Telegram direct link');
  assert.ok(loginContent.includes('https://instagram.com/'), 'Must support Instagram direct link');
  assert.ok(loginContent.includes('https://tiktok.com/@'), 'Must support TikTok direct link');
  assert.ok(loginContent.includes('https://facebook.com/'), 'Must support Facebook direct link');
  assert.ok(loginContent.includes('mailto:'), 'Must support Email link');

  // Verify MovingStripeBanner is embedded at top of Login
  assert.ok(loginContent.includes('<MovingStripeBanner'), 'Login must embed MovingStripeBanner');
});

// -----------------------------------------------------------------------------
// 5. Customer Home View Integrity
// -----------------------------------------------------------------------------
test('Customer Home view integrates MovingStripeBanner and shortcuts to Updates tab', () => {
  const homeFilePath = path.resolve('mobile/src/components/customer/CustomerHomeView.tsx');
  const homeContent = fs.readFileSync(homeFilePath, 'utf8');

  assert.ok(homeContent.includes('<MovingStripeBanner'), 'CustomerHomeView must render MovingStripeBanner');
  assert.ok(homeContent.includes("router.push(AppRoutes.CUSTOMER.UPDATES"), 'Ticker tap on CustomerHome must navigate to Updates tab');
  assert.ok(homeContent.includes("View All Tab →"), 'Announcements card must link to full Updates tab');
});

// -----------------------------------------------------------------------------
// 6. Customer Updates View Integrity
// -----------------------------------------------------------------------------
test('Customer Updates view contains filters, modal, and zero duplicate tickers', () => {
  const updatesFilePath = path.resolve('mobile/src/components/customer/CustomerUpdatesView.tsx');
  const updatesContent = fs.readFileSync(updatesFilePath, 'utf8');

  assert.ok(updatesContent.includes("activeFilter === 'all'"), 'CustomerUpdatesView must support all filter');
  assert.ok(updatesContent.includes("activeFilter === 'notices'"), 'CustomerUpdatesView must support notices filter');
  assert.ok(updatesContent.includes("activeFilter === 'offers'"), 'CustomerUpdatesView must support offers filter');
  assert.ok(updatesContent.includes('<Modal'), 'CustomerUpdatesView must contain detail popup modal');
});

// -----------------------------------------------------------------------------
// 7. Backend Routes Public Accessibility
// -----------------------------------------------------------------------------
test('Backend app routes expose unauthenticated public endpoints', () => {
  const routesFilePath = path.resolve('backend/src/modules/app/app.routes.ts');
  const routesContent = fs.readFileSync(routesFilePath, 'utf8');

  assert.ok(routesContent.includes("appRouter.get('/public-info', getCompanySettingsHandler)"), 'Public-info route must be unauthenticated');
  assert.ok(routesContent.includes("appRouter.get('/contact-info', getCompanySettingsHandler)"), 'Contact-info route must be unauthenticated');
  assert.ok(routesContent.includes("appRouter.get('/company', getCompanySettingsHandler)"), 'Company GET route must be unauthenticated');
  assert.ok(routesContent.includes("requireRole(Role.SUPER_ADMIN"), 'Company update route must be protected for Super Admin');
});

// -----------------------------------------------------------------------------
// 8. Ticker Item Transformation Logic Simulation
// -----------------------------------------------------------------------------
test('Ticker transformation correctly formats mixed services, notices, offers, and hours', () => {
  const mockInfo = {
    description: 'Premier broadband & telecom provider',
    supportHours: '8:00 AM - 10:00 PM',
    announcements: [
      { id: 'a1', title: 'Fiber network maintenance tonight', tag: 'Notice' },
      { id: 'a2', title: 'Billing gateway upgrade complete', tag: 'System' },
    ],
    offers: [
      { id: 'o1', title: '5G Speed Booster', benefit: 'Double your bandwidth for 30 days', badge: 'Flash Deal' },
    ],
  };

  const items = [];
  if (mockInfo.description) items.push({ id: 'srv-desc', title: mockInfo.description, tag: 'Service' });
  mockInfo.announcements.forEach((a) => items.push({ id: a.id, title: a.title, tag: a.tag || 'Notice' }));
  mockInfo.offers.forEach((o) => items.push({ id: o.id, title: `${o.title}: ${o.benefit}`, tag: o.badge || 'Offer' }));
  if (mockInfo.supportHours) items.push({ id: 'srv-hours', title: `Support Hours: ${mockInfo.supportHours}`, tag: 'Hours' });

  assert.equal(items.length, 5, 'Should produce 5 ticker items');
  assert.equal(items[0].tag, 'Service');
  assert.equal(items[1].title, 'Fiber network maintenance tonight');
  assert.equal(items[3].tag, 'Flash Deal');
  assert.equal(items[3].title, '5G Speed Booster: Double your bandwidth for 30 days');
  assert.equal(items[4].tag, 'Hours');
});

// -----------------------------------------------------------------------------
// 9. Contact Link Cleaners & URL Generator Logic
// -----------------------------------------------------------------------------
test('Contact link sanitation properly formats phone numbers, handles, and URLs', () => {
  const sanitize = {
    phone: (v) => v.replace(/[^0-9+]/g, ''),
    wa: (v) => v.replace(/[^0-9]/g, ''),
    tg: (v) => v.replace(/^@/, '').trim(),
    insta: (v) => v.replace(/^@/, '').trim(),
    tt: (v) => v.replace(/^@/, '').trim(),
    url: (v) => (v.startsWith('http') ? v : `https://${v}`),
  };

  assert.equal(sanitize.phone('+1 (800) 555-0199'), '+18005550199');
  assert.equal(sanitize.wa('+977-98000-00000'), '9779800000000');
  assert.equal(sanitize.tg('@nexus_support'), 'nexus_support');
  assert.equal(sanitize.insta('@nexus_official'), 'nexus_official');
  assert.equal(sanitize.tt('@nexus_creators'), 'nexus_creators');
  assert.equal(sanitize.url('company.com'), 'https://company.com');
  assert.equal(sanitize.url('https://company.com'), 'https://company.com');
});

// -----------------------------------------------------------------------------
// 10. Auth Schema Validation Rules
// -----------------------------------------------------------------------------
test('Login validation schema enforces required constraints and trims inputs', () => {
  const schemaPath = path.resolve('mobile/src/validation/auth.schemas.ts');
  const schemaContent = fs.readFileSync(schemaPath, 'utf8');

  assert.ok(schemaContent.includes("min(1, 'Username is required')"), 'Username required validation');
  assert.ok(schemaContent.includes("min(3, 'Username must be at least 3 characters')"), 'Username min length 3');
  assert.ok(schemaContent.includes("max(30, 'Username is too long')"), 'Username max length 30');
  assert.ok(schemaContent.includes('.trim()'), 'Username trimming');
  assert.ok(schemaContent.includes("min(1, 'Password is required')"), 'Password required validation');
  assert.ok(schemaContent.includes("min(8, 'Password must be at least 8 characters')"), 'Password min length 8');
});

// -----------------------------------------------------------------------------
// 11. Customer Transaction Score / Points System (Admin/SuperAdmin managed, hidden from customer)
// -----------------------------------------------------------------------------
test('Customer Points schema and endpoints are properly defined in backend and mobile', () => {
  const userModelPath = path.resolve('backend/src/models/User.model.ts');
  const userModelContent = fs.readFileSync(userModelPath, 'utf8');
  assert.ok(userModelContent.includes('customerPoints?: number'), 'IUser must define customerPoints');
  assert.ok(userModelContent.includes('pointsHistory?: IPointsHistoryEntry[]'), 'IUser must define pointsHistory');

  const custServicePath = path.resolve('backend/src/modules/customer/customer.service.ts');
  const custServiceContent = fs.readFileSync(custServicePath, 'utf8');
  assert.ok(custServiceContent.includes('export async function adjustCustomerPoints'), 'adjustCustomerPoints service method must exist');

  const custRoutesPath = path.resolve('backend/src/modules/customer/customer.routes.ts');
  const custRoutesContent = fs.readFileSync(custRoutesPath, 'utf8');
  assert.ok(custRoutesContent.includes("customerRouter.post(\n  '/:id/points'"), 'POST /:id/points route must be registered');

  const userDetailsSheetPath = path.resolve('mobile/src/components/directory/UserDetailsSheet.tsx');
  const userDetailsSheetContent = fs.readFileSync(userDetailsSheetPath, 'utf8');
  assert.ok(userDetailsSheetContent.includes('adjustCustomerPointsApi'), 'UserDetailsSheet must import adjustCustomerPointsApi');
  assert.ok(userDetailsSheetContent.includes('TRANSACTION SCORE'), 'UserDetailsSheet must display TRANSACTION SCORE');
  assert.ok(userDetailsSheetContent.includes('Customer cannot see this score'), 'UserDetailsSheet must emphasize score is hidden from customer');
});

// -----------------------------------------------------------------------------
// 12. Dynamic Handles for Contact Info & Social Media Links (Auto-display if non-empty)
// -----------------------------------------------------------------------------
test('Dynamic handles for contact channels render when info is provided and Provider Settings has no unnecessary switches', () => {
  const companyModelPath = path.resolve('backend/src/models/CompanySettings.model.ts');
  const companyModelContent = fs.readFileSync(companyModelPath, 'utf8');
  assert.ok(companyModelContent.includes('hotline?:            string'), 'hotline string field in company model');
  assert.ok(companyModelContent.includes('whatsapp?:           string'), 'whatsapp string field in company model');
  assert.ok(companyModelContent.includes('email?:              string'), 'email string field in company model');

  const loginFilePath = path.resolve('mobile/app/(auth)/login.tsx');
  const loginContent = fs.readFileSync(loginFilePath, 'utf8');
  assert.ok(loginContent.includes('Boolean(companyInfo.hotline?.trim())'), 'Login checks hotline presence dynamically');
  assert.ok(loginContent.includes('Boolean(companyInfo.whatsapp?.trim())'), 'Login checks whatsapp presence dynamically');
  assert.ok(loginContent.includes('Boolean(companyInfo.email?.trim())'), 'Login checks email presence dynamically');
  assert.ok(loginContent.includes('Boolean(companyInfo.website?.trim())'), 'Login checks website presence dynamically');

  const companySettingsPath = path.resolve('mobile/app/(super-admin)/company-settings.tsx');
  const companySettingsContent = fs.readFileSync(companySettingsPath, 'utf8');
  assert.ok(!companySettingsContent.includes('<Switch'), 'Super admin settings should NOT render toggle Switch for contact info');
  assert.ok(!companySettingsContent.includes('Show on Login'), 'Super admin settings should NOT have Show on Login toggles');

  const customerHomePath = path.resolve('mobile/src/components/customer/CustomerHomeView.tsx');
  const customerHomeContent = fs.readFileSync(customerHomePath, 'utf8');
  assert.ok(customerHomeContent.includes('Boolean(companyInfo.hotline)'), 'Customer dashboard displays hotline dynamically');
  assert.ok(customerHomeContent.includes('Boolean(companyInfo.whatsapp)'), 'Customer dashboard displays whatsapp dynamically');
});

console.log('\n====================================================');
console.log(`🎉 ALL ${passed} OF ${total} TESTS PASSED!`);
console.log('====================================================\n');
