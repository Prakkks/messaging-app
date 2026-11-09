// /**
//  * seed-super-admin.ts
//  *
//  * One-time CLI script to bootstrap the first SUPER_ADMIN account.
//  * Run with: npx tsx scripts/seed-super-admin.ts
//  *
//  * Reads credentials from env vars — never hardcoded.
//  * Safe to run multiple times (idempotent — skips if username already exists).
//  */

// import 'dotenv/config';
// import mongoose from 'mongoose';
// import { z } from 'zod';
// import { User } from '../src/models/User.model.js';
// import { hashPassword } from '../src/utils/hash.js';
// import { Role, AccountStatus } from '../src/models/types/enums.js';

// // ── Validate required env vars ─────────────────────────────────────────────

// const seedEnv = z.object({
//   MONGODB_URI:              z.string().min(1),
//   SUPER_ADMIN_USERNAME:     z.string().min(3).max(30),
//   SUPER_ADMIN_PASSWORD:     z.string().min(10),
//   SUPER_ADMIN_DISPLAY_NAME: z.string().min(2).default('Super Admin'),
// }).parse(process.env);

// // ── Run ────────────────────────────────────────────────────────────────────

// async function run(): Promise<void> {
//   await mongoose.connect(seedEnv.MONGODB_URI);
//   console.log('✅ Connected to MongoDB');

//   const existing = await User.findOne({ username: seedEnv.SUPER_ADMIN_USERNAME });
//   if (existing) {
//     console.log(`ℹ️  SUPER_ADMIN "${seedEnv.SUPER_ADMIN_USERNAME}" already exists — skipping.`);
//     return;
//   }

//   const passwordHash = await hashPassword(seedEnv.SUPER_ADMIN_PASSWORD);

//   await User.create({
//     role:          Role.SUPER_ADMIN,
//     username:      seedEnv.SUPER_ADMIN_USERNAME,
//     displayName:   seedEnv.SUPER_ADMIN_DISPLAY_NAME,
//     passwordHash,
//     accountStatus: AccountStatus.ACTIVE,
//   });

//   console.log(`✅ SUPER_ADMIN "${seedEnv.SUPER_ADMIN_USERNAME}" created successfully.`);
// }

// run()
//   .catch((err) => { console.error('❌ Seed failed:', err); process.exit(1); })
//   .finally(() => mongoose.disconnect());




/**
 * seed-super-admin.ts
 *
 * Deletes ALL existing SUPER_ADMIN accounts and creates one fresh account.
 *
 * Run with: npx tsx scripts/seed-super-admin.ts
 */

import 'dotenv/config';
import mongoose from 'mongoose';
import { z } from 'zod';
import { User } from '../src/models/User.model.js';
import { hashPassword } from '../src/utils/hash.js';
import { Role, AccountStatus } from '../src/models/types/enums.js';

const seedEnv = z.object({
  MONGODB_URI: z.string().min(1),
  SUPER_ADMIN_USERNAME: z.string().min(3).max(30),
  SUPER_ADMIN_PASSWORD: z.string().min(10),
  SUPER_ADMIN_DISPLAY_NAME: z.string().min(2).default('Super Admin'),
}).parse(process.env);

async function run(): Promise<void> {
  await mongoose.connect(seedEnv.MONGODB_URI);
  console.log('✅ Connected to MongoDB');

  // Delete ALL existing Super Admin accounts
  const result = await User.deleteMany({
    role: Role.SUPER_ADMIN,
  });

  console.log(`🗑️ Deleted ${result.deletedCount} existing SUPER_ADMIN account(s).`);

  // Hash password
  const passwordHash = await hashPassword(seedEnv.SUPER_ADMIN_PASSWORD);

  // Create exactly one fresh Super Admin
  await User.create({
    role: Role.SUPER_ADMIN,
    username: seedEnv.SUPER_ADMIN_USERNAME,
    displayName: seedEnv.SUPER_ADMIN_DISPLAY_NAME,
    passwordHash,
    accountStatus: AccountStatus.ACTIVE,
  });

  console.log(
    `✅ SUPER_ADMIN "${seedEnv.SUPER_ADMIN_USERNAME}" created successfully.`
  );
}

run()
  .catch((err) => {
    console.error('❌ Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });