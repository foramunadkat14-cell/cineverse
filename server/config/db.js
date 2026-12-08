import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer = null;

export async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  let uri = env.mongodbUri;
  const shouldUseMemory =
    !env.isProd &&
    (env.useInMemoryDb || !uri || uri.includes('<username>') || uri.includes('<cluster>'));

  if (shouldUseMemory) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri('cineverse');
    console.log(`[DB] Started local MongoMemoryServer for development: ${uri}`);
  } else if (!uri) {
    throw new Error('MONGODB_URI is required when USE_IN_MEMORY_DB is not enabled.');
  }

  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, {
    maxPoolSize: 20,
    serverSelectionTimeoutMS: 10000,
  });

  console.log(`[DB] Connected to MongoDB (${mongoose.connection.name})`);
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

export function isUsingMemoryDB() {
  return Boolean(memoryServer);
}
