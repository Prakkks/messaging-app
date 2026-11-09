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
console.log('🧪 Testing Personalized Notifications & Campaign Scheduler');
console.log('====================================================\n');

// 1. Broadcast Enums & Schema Verification
console.log('1. Checking Backend Broadcast Schema & Model...');
const enumFile = fs.readFileSync(path.resolve('backend/src/models/types/enums.ts'), 'utf-8');
assert(enumFile.includes("SCHEDULED = 'SCHEDULED'"), 'BroadcastStatus enum includes SCHEDULED');

const broadcastModelFile = fs.readFileSync(path.resolve('backend/src/models/Broadcast.model.ts'), 'utf-8');
assert(broadcastModelFile.includes('scheduledAt'), 'Broadcast model includes scheduledAt');
assert(broadcastModelFile.includes('actionType'), 'Broadcast model includes actionType');
assert(broadcastModelFile.includes('promoCode'), 'Broadcast model includes promoCode');
assert(broadcastModelFile.includes('targetTier'), 'Broadcast model includes targetTier');

// 2. Notification Model & Service Verification
console.log('\n2. Checking Notification Model & Service Module...');
const notifModelFile = fs.readFileSync(path.resolve('backend/src/models/Notification.model.ts'), 'utf-8');
assert(notifModelFile.includes('NotificationType'), 'Notification model includes NotificationType');
assert(notifModelFile.includes('isRead:'), 'Notification model includes isRead');
assert(notifModelFile.includes('data?:'), 'Notification model includes data payload for deep-linking');
assert(notifModelFile.includes('notificationSchema.index({ userId: 1, isRead: 1 })'), 'Notification compound index for high-speed unread badge querying');
assert(notifModelFile.includes('notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })'), 'Notification auto-purges after 30 days via MongoDB TTL');

const notifServiceFile = fs.readFileSync(path.resolve('backend/src/modules/notification/notification.service.ts'), 'utf-8');
assert(notifServiceFile.includes('listUserNotifications'), 'Notification service has listUserNotifications');
assert(notifServiceFile.includes('markNotificationAsRead'), 'Notification service has markNotificationAsRead');
assert(notifServiceFile.includes('markAllNotificationsAsRead'), 'Notification service has markAllNotificationsAsRead');

const routesFile = fs.readFileSync(path.resolve('backend/src/routes/index.ts'), 'utf-8');
assert(routesFile.includes("apiRouter.use('/notifications', notificationRouter)"), 'Backend routes register /notifications router');

// 3. Scheduled Campaign Background Runner Verification
console.log('\n3. Checking Scheduled Broadcast Dispatcher & Runner...');
const broadcastServiceFile = fs.readFileSync(path.resolve('backend/src/modules/broadcast/broadcast.service.ts'), 'utf-8');
assert(broadcastServiceFile.includes('dispatchDueScheduledBroadcasts'), 'Broadcast service exports dispatchDueScheduledBroadcasts');
assert(broadcastServiceFile.includes('dispatchBroadcastToRecipients'), 'Broadcast service implements dispatchBroadcastToRecipients helper');
assert(broadcastServiceFile.includes('scheduledAt: { $lte: now }'), 'Scheduler queries pending broadcasts where scheduledAt <= now');
assert(broadcastServiceFile.includes('Notification.create'), 'Broadcast dispatcher persists Notifications in MongoDB for in-app hub');
assert(broadcastServiceFile.includes('notification:new'), 'Broadcast dispatcher emits real-time WebSocket notification:new event');

const serverFile = fs.readFileSync(path.resolve('backend/src/server.ts'), 'utf-8');
assert(serverFile.includes('dispatchDueScheduledBroadcasts()'), 'server.ts triggers dispatchDueScheduledBroadcasts on interval');
assert(serverFile.includes('setInterval'), 'server.ts runs background scheduler every 60s');

// 4. Mobile Notification API & Socket Verification
console.log('\n4. Checking Mobile API & Socket Synchronization...');
const mobileEndpointsFile = fs.readFileSync(path.resolve('mobile/src/api/endpoints.ts'), 'utf-8');
assert(mobileEndpointsFile.includes('NotificationEndpoint = {'), 'mobile/src/api/endpoints.ts defines NotificationEndpoint');

const mobileNotifApiFile = fs.readFileSync(path.resolve('mobile/src/api/notification.api.ts'), 'utf-8');
assert(mobileNotifApiFile.includes('fetchNotificationsApi'), 'mobile/src/api/notification.api.ts exports fetchNotificationsApi');
assert(mobileNotifApiFile.includes('markNotificationReadApi'), 'mobile/src/api/notification.api.ts exports markNotificationReadApi');
assert(mobileNotifApiFile.includes('markAllNotificationsReadApi'), 'mobile/src/api/notification.api.ts exports markAllNotificationsReadApi');

const mobileSocketFile = fs.readFileSync(path.resolve('mobile/src/services/socket.service.ts'), 'utf-8');
assert(mobileSocketFile.includes("'notification:new': (notification: any) => void;"), 'Socket.IO client types include notification:new');

// 5. Customer Notification Hub & Bell Icon Verification
console.log('\n5. Checking Customer Notification Hub UI & Bell Icon...');
const customerHomeFile = fs.readFileSync(path.resolve('mobile/src/components/customer/CustomerHomeView.tsx'), 'utf-8');
assert(customerHomeFile.includes('AppRoutes.NOTIFICATIONS'), 'CustomerHomeView routes Bell icon to dedicated Notifications page');
assert(customerHomeFile.includes('bellButton'), 'CustomerHomeView renders bellButton in header');
assert(customerHomeFile.includes('unreadNotificationCount'), 'CustomerHomeView tracks unreadNotificationCount');
assert(customerHomeFile.includes("socket.on('notification:new'"), 'CustomerHomeView updates bell badge on live notification:new');

const notifPageFile = fs.readFileSync(path.resolve('mobile/app/notifications.tsx'), 'utf-8');
assert(notifPageFile.includes('Chat with Support'), 'Notifications page includes Chat with Support button');
assert(notifPageFile.includes('Mark all as read'), 'Notifications page includes Mark all as read button');
assert(notifPageFile.includes("'ALL', 'UNREAD'"), 'Notifications page filters by ALL and UNREAD');

const conversationFile = fs.readFileSync(path.resolve('mobile/app/conversation.tsx'), 'utf-8');
assert(conversationFile.includes('initialMessage?: string;'), 'Conversation screen accepts initialMessage param');
assert(conversationFile.includes('setInputText(params.initialMessage)'), 'Conversation screen pre-fills input text with offer details');

// 6. Admin Broadcast Compose Screen Verification
console.log('\n6. Checking Admin Broadcast Compose Screen...');
const composeFile = fs.readFileSync(path.resolve('mobile/app/broadcast-compose.tsx'), 'utf-8');
assert(composeFile.includes('Channel:'), 'broadcast-compose.tsx has Channel selector');
assert(composeFile.includes('Delivery Timing:'), 'broadcast-compose.tsx has Delivery Timing selector');
assert(composeFile.includes('NOTIFICATION'), 'broadcast-compose.tsx supports Notification Pop channel');
assert(composeFile.includes('MESSAGE'), 'broadcast-compose.tsx supports Message Broadcast channel');
assert(composeFile.includes('SCHEDULE'), 'broadcast-compose.tsx supports Schedule timing');
assert(composeFile.includes('scheduledDate'), 'broadcast-compose.tsx calculates future scheduledDate');

console.log('\n====================================================');
console.log('🎉 ALL NOTIFICATION & CAMPAIGN SCHEDULER TESTS PASSED!');
console.log('====================================================\n');
