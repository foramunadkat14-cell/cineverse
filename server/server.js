import http from 'http';
import { assertProductionSecrets, env } from './config/env.js';
import { connectDB, disconnectDB, isUsingMemoryDB } from './config/db.js';
import { createApp } from './app.js';
import { initWatchPartySocket } from './sockets/watchPartySocket.js';
import {
  ensureSampleHlsStreams,
  seedDatabaseIfEmpty,
} from './services/seedService.js';

async function bootstrap() {
  assertProductionSecrets();
  await connectDB();

  const app = createApp();
  const httpServer = http.createServer(app);
  initWatchPartySocket(httpServer);

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(`[CineVerse API] Listening on port ${env.port} (${env.nodeEnv})`);

    // Prepare demo catalog and HLS streams after port bind so cloud health checks pass immediately
    (async () => {
      try {
        if (isUsingMemoryDB() || process.env.AUTO_SEED === 'true') {
          await seedDatabaseIfEmpty();
        }
        await ensureSampleHlsStreams();
      } catch (err) {
        console.error('[CineVerse API] Background media/seed init warning:', err.message);
      }
    })();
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
