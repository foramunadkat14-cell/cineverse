import { ensureDemoMediaAssets } from '../services/demoMediaService.js';

async function main() {
  console.log('[Demo Media] Generating posters, backdrops, subtitles, and sample MP4 videos...');
  await ensureDemoMediaAssets();
  console.log('[Demo Media] Done.');
}

main().catch((err) => {
  console.error('[Demo Media] Failed:', err);
  process.exit(1);
});
