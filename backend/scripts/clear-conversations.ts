import 'dotenv/config';
import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import { Conversation } from '../src/models/Conversation.model.js';
import { Message } from '../src/models/Message.model.js';
import { InternalNote } from '../src/models/InternalNote.model.js';
import { MediaAsset } from '../src/models/MediaAsset.model.js';

async function run(): Promise<void> {
  const uri = process.env.MONGODB_URI || 'mongodb://localhost:27017/company_dev';
  console.log(`Connecting to ${uri}...`);
  await mongoose.connect(uri);
  console.log('✅ Connected to MongoDB');

  const convCount = await Conversation.countDocuments();
  const msgCount = await Message.countDocuments();
  const noteCount = await InternalNote.countDocuments();
  const mediaCount = await MediaAsset.countDocuments();

  console.log(`Found:`);
  console.log(`- ${convCount} conversations`);
  console.log(`- ${msgCount} messages`);
  console.log(`- ${noteCount} internal notes`);
  console.log(`- ${mediaCount} media assets`);

  const deletedConvs = await Conversation.deleteMany({});
  const deletedMsgs = await Message.deleteMany({});
  const deletedNotes = await InternalNote.deleteMany({});
  const deletedMedia = await MediaAsset.deleteMany({});

  console.log(`\n🧹 Cleared from DB:`);
  console.log(`- Deleted ${deletedConvs.deletedCount} conversations`);
  console.log(`- Deleted ${deletedMsgs.deletedCount} messages`);
  console.log(`- Deleted ${deletedNotes.deletedCount} internal notes`);
  console.log(`- Deleted ${deletedMedia.deletedCount} media assets`);

  // Optionally clean local uploaded files in dev
  const uploadDir = path.resolve(process.cwd(), 'uploads');
  if (fs.existsSync(uploadDir)) {
    const files = fs.readdirSync(uploadDir);
    let removedFiles = 0;
    for (const f of files) {
      if (f !== '.gitkeep') {
        try {
          fs.unlinkSync(path.join(uploadDir, f));
          removedFiles++;
        } catch {
          // ignore
        }
      }
    }
    console.log(`- Deleted ${removedFiles} local upload files`);
  }

  await mongoose.disconnect();
  console.log('✅ All conversations cleared. Database is fresh!');
}

run().catch((err) => {
  console.error('❌ Error clearing conversations:', err);
  process.exit(1);
});

