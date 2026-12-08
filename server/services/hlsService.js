import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import ffmpegStatic from 'ffmpeg-static';
import { env } from '../config/env.js';
import { MEDIA_ROOT } from '../middleware/uploadMiddleware.js';
import { Movie } from '../models/Movie.js';
import { resolveSafeMediaPath, uploadObject, isS3Enabled } from './storageService.js';

const activeLiveIngests = new Map();

export function getFFmpegBinary() {
  const bin = env.ffmpegPath || ffmpegStatic || 'ffmpeg';
  if (bin !== 'ffmpeg' && fs.existsSync(bin) && process.platform !== 'win32') {
    try {
      fs.chmodSync(bin, 0o755);
    } catch {
      // ignore chmod errors
    }
  }
  return bin;
}

function runFFmpeg(args) {
  return new Promise((resolve, reject) => {
    const bin = getFFmpegBinary();
    const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 8000) {
        stderr = stderr.slice(-8000);
      }
    });

    proc.on('error', (err) => {
      reject(new Error(`FFmpeg failed to start: ${err.message}`));
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve({ stderr });
      } else {
        reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-1000)}`));
      }
    });
  });
}

async function probeHasAudio(inputPath) {
  return new Promise((resolve) => {
    const bin = getFFmpegBinary();
    const proc = spawn(bin, ['-i', inputPath], { stdio: ['ignore', 'ignore', 'pipe'] });
    let output = '';
    proc.stderr.on('data', (d) => {
      output += d.toString();
    });
    proc.on('close', () => {
      resolve(/Stream #\d+:\d+.*Audio:/i.test(output));
    });
    proc.on('error', () => resolve(false));
  });
}

/**
 * Transcodes an MP4 video into adaptive 480p, 720p, and 1080p HLS renditions
 * with master playlist and MPEG-TS segments.
 */
export async function transcodeToHLS({ movieId, inputStorageKey }) {
  const inputPath = resolveSafeMediaPath(inputStorageKey);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input video not found for transcoding: ${inputStorageKey}`);
  }

  const hlsRelativeDir = path.posix.join('hls', String(movieId));
  const outputDir = path.join(MEDIA_ROOT, hlsRelativeDir);
  await fs.promises.mkdir(outputDir, { recursive: true });

  await Movie.findByIdAndUpdate(movieId, {
    transcodingStatus: 'processing',
    transcodingError: '',
  });

  try {
    const hasAudio = await probeHasAudio(inputPath);
    const profiles = [
      { name: '480p', height: 480, bandwidth: 1200000, videoBitrate: '1000k', maxrate: '1200k', bufsize: '2000k', resolution: '854x480' },
      { name: '720p', height: 720, bandwidth: 2800000, videoBitrate: '2400k', maxrate: '2800k', bufsize: '4800k', resolution: '1280x720' },
      { name: '1080p', height: 1080, bandwidth: 5200000, videoBitrate: '4500k', maxrate: '5200k', bufsize: '9000k', resolution: '1920x1080' },
    ];

    for (const profile of profiles) {
      const variantDir = path.join(outputDir, profile.name);
      await fs.promises.mkdir(variantDir, { recursive: true });

      const args = [
        '-y',
        '-i',
        inputPath,
        '-vf',
        `scale=-2:${profile.height}`,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-profile:v',
        'main',
        '-crf',
        '22',
        '-b:v',
        profile.videoBitrate,
        '-maxrate',
        profile.maxrate,
        '-bufsize',
        profile.bufsize,
        '-g',
        '48',
        '-keyint_min',
        '48',
        '-sc_threshold',
        '0',
      ];

      if (hasAudio) {
        args.push('-c:a', 'aac', '-b:a', '128k', '-ar', '48000');
      } else {
        args.push('-an');
      }

      args.push(
        '-f',
        'hls',
        '-hls_time',
        '4',
        '-hls_playlist_type',
        'vod',
        '-hls_segment_filename',
        path.join(variantDir, 'seg_%03d.ts'),
        path.join(variantDir, 'playlist.m3u8')
      );

      await runFFmpeg(args);
    }

    const masterLines = ['#EXTM3U', '#EXT-X-VERSION:3'];
    for (const profile of profiles) {
      masterLines.push(
        `#EXT-X-STREAM-INF:BANDWIDTH=${profile.bandwidth},RESOLUTION=${profile.resolution},NAME="${profile.name}"`
      );
      masterLines.push(`${profile.name}/playlist.m3u8`);
    }

    const masterPath = path.join(outputDir, 'master.m3u8');
    await fs.promises.writeFile(masterPath, masterLines.join('\n') + '\n', 'utf8');

    // If S3 object storage is configured, sync generated HLS files to S3
    if (isS3Enabled()) {
      const filesToUpload = [masterPath];
      for (const profile of profiles) {
        const variantDir = path.join(outputDir, profile.name);
        const entries = await fs.promises.readdir(variantDir);
        for (const entry of entries) {
          filesToUpload.push(path.join(variantDir, entry));
        }
      }
      for (const file of filesToUpload) {
        const rel = path.relative(MEDIA_ROOT, file).replace(/\\/g, '/');
        const buf = await fs.promises.readFile(file);
        const contentType = file.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t';
        await uploadObject(rel, buf, contentType);
      }
    }

    const manifestUrl = `/api/hls/${movieId}/manifest`;
    await Movie.findByIdAndUpdate(movieId, {
      videoType: 'hls',
      hlsManifestUrl: manifestUrl,
      transcodingStatus: 'ready',
      transcodingError: '',
    });

    return {
      movieId,
      manifestUrl,
      variants: profiles.map((p) => p.name),
    };
  } catch (err) {
    await Movie.findByIdAndUpdate(movieId, {
      transcodingStatus: 'failed',
      transcodingError: err.message,
    });
    throw err;
  }
}

/**
 * Authorized Live Channel Ingest (distinct from VOD MP4/HLS):
 * Packages an RTMP/SRT/MPEG-TS live feed via FFmpeg into rolling low-latency HLS segments.
 */
export async function startLiveChannelIngest({ movieId, ingestUrl }) {
  if (activeLiveIngests.has(String(movieId))) {
    return { status: 'already_running', movieId };
  }

  const liveDir = path.join(MEDIA_ROOT, 'live', String(movieId));
  await fs.promises.mkdir(liveDir, { recursive: true });

  const bin = getFFmpegBinary();
  const playlistPath = path.join(liveDir, 'master.m3u8');
  const args = [
    '-re',
    '-i',
    ingestUrl,
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-tune',
    'zerolatency',
    '-g',
    '30',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-f',
    'hls',
    '-hls_time',
    '2',
    '-hls_list_size',
    '6',
    '-hls_flags',
    'delete_segments+append_list',
    '-hls_segment_filename',
    path.join(liveDir, 'live_%05d.ts'),
    playlistPath,
  ];

  const proc = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  activeLiveIngests.set(String(movieId), proc);

  proc.on('close', () => {
    activeLiveIngests.delete(String(movieId));
  });

  await Movie.findByIdAndUpdate(movieId, {
    videoType: 'live',
    hlsManifestUrl: `/api/hls/${movieId}/manifest`,
    transcodingStatus: 'ready',
  });

  return { status: 'started', movieId, manifestUrl: `/api/hls/${movieId}/manifest` };
}

export function stopLiveChannelIngest(movieId) {
  const key = String(movieId);
  const proc = activeLiveIngests.get(key);
  if (!proc) return false;
  proc.kill('SIGTERM');
  activeLiveIngests.delete(key);
  return true;
}

export function getLiveIngestStatus(movieId) {
  return activeLiveIngests.has(String(movieId)) ? 'live' : 'offline';
}
