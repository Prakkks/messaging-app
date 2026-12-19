import mongoose from 'mongoose';
import { env } from './env.js';

const MONGOOSE_OPTIONS: mongoose.ConnectOptions = {
  maxPoolSize: 50,
  minPoolSize: 5,
  maxIdleTimeMS: 30_000,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45_000,
  connectTimeoutMS: 10_000,
  autoIndex: true,
};

export async function connectDatabase(): Promise<void> {
  await mongoose.connect(env.MONGODB_URI, MONGOOSE_OPTIONS);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
}
