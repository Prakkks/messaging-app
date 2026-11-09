import mongoose from 'mongoose';
import { env } from './env.js';

const MONGOOSE_OPTIONS: mongoose.ConnectOptions = {
  maxPoolSize: 50,               // High concurrency socket pool for simultaneous requests/transactions
  minPoolSize: 5,                // Keep warm connections ready to eliminate cold-start latency
  maxIdleTimeMS: 30_000,         // Recycle idle connections cleanly
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45_000,
  connectTimeoutMS: 10_000,
  autoIndex: true,
};

export async function connectDatabase(): Promise<void> {
  mongoose.connection.on('connected', () => {
    console.log('🍃 MongoDB connected');
  });

  mongoose.connection.on('error', (err: Error) => {
    console.error('❌ MongoDB connection error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('⚠️  MongoDB disconnected');
  });

  await mongoose.connect(env.MONGODB_URI, MONGOOSE_OPTIONS);
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  console.log('🍃 MongoDB disconnected gracefully');
}
