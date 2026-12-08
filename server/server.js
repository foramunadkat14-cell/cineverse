import http from 'http';
import { env } from './config/env.js';
import { connectDB, disconnectDB, isUsingMemoryDB } from './config/db.js';
import { createApp } from './app.js';
import { initWatchPartySocket } from './sockets/watchPartySocket.js';
import {
  ensureSampleHlsStreams,
  seedDatabaseIfEmpty,
} from './services/seedService.js';

async function bootstrap() {
  await connectDB();

  // In local development or when AUTO_SEED=true on fresh production DB, ensure demo data exists
  if (isUsingMemoryDB() || process.env.AUTO_SEED === 'true') {
    await seedDatabaseIfEmpty();
  }
  await ensureSampleHlsStreams();

  const app = createApp();
  const httpServer = http.createServer(app);
  initWatchPartySocket(httpServer);

  httpServer.listen(env.port, () => {
    console.log(`[CineVerse API] Listening on port ${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async (signal) => {
    console.log(`[CineVerse API] Received ${signal}. Closing server...`);
    httpServer.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[CineVerse API] Fatal startup error:', err);
  process.exit(1);
});
