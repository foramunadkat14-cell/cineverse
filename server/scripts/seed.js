import { connectDB, disconnectDB } from '../config/db.js';
import { seedDatabaseIfEmpty } from '../services/seedService.js';

async function run() {
  await connectDB();
  const res = await seedDatabaseIfEmpty({ force: true });
  console.log('[Seed Script] Result:', res);
  await disconnectDB();
}

run().catch((err) => {
  console.error('[Seed Script] Failed:', err);
  process.exit(1);
});
