import fs from 'fs';
import path from 'path';
import { Movie } from '../models/Movie.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { parseByteRange } from '../services/rangeParser.js';
import {
  createMediaStream,
  getMediaMetadata,
  getMimeTypeForFile,
  isS3Enabled,
  resolveSafeMediaPath,
} from '../services/storageService.js';
import { extractTokenFromRequest } from '../middleware/authMiddleware.js';

function attachStreamCleanup(req, res, stream) {
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (stream && typeof stream.destroy === 'function' && !stream.destroyed) {
      stream.destroy();
    }
  };

  req.on('close', cleanup);
  res.on('close', cleanup);
  stream.on('error', (err) => {
    cleanup();
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Stream read failure', error: err.message });
    } else {
      res.end();
    }
  });
}

export const streamMovie = asyncHandler(async (req, res) => {
  const { movieId } = req.params;
  const movie = await Movie.findById(movieId).lean();

  if (!movie || (!movie.isPublished && req.user?.role !== 'admin')) {
    throw new ApiError(404, 'Movie not found');
  }

  if (!movie.videoStorageKey) {
    throw new ApiError(404, 'No direct MP4 stream source configured for this movie');
  }

  const metadata = await getMediaMetadata(movie.videoStorageKey);
  const fileSize = metadata.size;
  const contentType = metadata.contentType || 'video/mp4';

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', String(fileSize));
    return res.status(200).end();
  }

  const rangeHeader = req.headers.range;
  if (!rangeHeader) {
    res.status(200);
    res.setHeader('Content-Length', String(fileSize));
    const stream = await createMediaStream(movie.videoStorageKey);
    attachStreamCleanup(req, res, stream);
    return stream.pipe(res);
  }

  const parsedRange = parseByteRange(rangeHeader, fileSize);
  if (!parsedRange.valid) {
    res.status(416);
    res.setHeader('Content-Range', `bytes */${fileSize}`);
    return res.json({
      success: false,
      message: parsedRange.reason || 'Requested range not satisfiable',
    });
  }

  const { start, end, chunkSize } = parsedRange;
  res.status(206);
  res.setHeader('Content-Range', `bytes ${start}-${end}/${fileSize}`);
  res.setHeader('Content-Length', String(chunkSize));

  const stream = await createMediaStream(movie.videoStorageKey, { start, end });
  attachStreamCleanup(req, res, stream);
  return stream.pipe(res);
});

function rewritePlaylistWithToken(playlistContent, baseAssetPrefix, token) {
  return playlistContent
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) {
        return line;
      }
      if (/^https?:\/\//i.test(trimmed)) {
        return trimmed;
      }
      const cleanRef = trimmed.replace(/^\/+/, '');
      const query = token ? `?token=${encodeURIComponent(token)}` : '';
      return `${baseAssetPrefix}/${cleanRef}${query}`;
    })
    .join('\n');
}

export const getHlsManifest = asyncHandler(async (req, res) => {
  const { movieId } = req.params;
  const movie = await Movie.findById(movieId).lean();

  if (!movie || (!movie.isPublished && req.user?.role !== 'admin')) {
    throw new ApiError(404, 'Movie not found');
  }

  const baseDir = movie.videoType === 'live' ? `live/${movieId}` : `hls/${movieId}`;
  const storageKey = `${baseDir}/master.m3u8`;
  const token = extractTokenFromRequest(req);

  // If movie uses an external authorized HLS URL (not self-hosted /api/hls/...), redirect or inform client
  if (movie.hlsManifestUrl && /^https?:\/\//i.test(movie.hlsManifestUrl)) {
    return res.redirect(302, movie.hlsManifestUrl);
  }

  let content;
  if (isS3Enabled()) {
    const stream = await createMediaStream(storageKey);
    const chunks = [];
    for await (const chunk of stream) {
      chunks.push(chunk);
    }
    content = Buffer.concat(chunks).toString('utf8');
  } else {
    const safePath = resolveSafeMediaPath(storageKey);
    if (!fs.existsSync(safePath)) {
      throw new ApiError(404, 'HLS manifest not available for this movie');
    }
    content = await fs.promises.readFile(safePath, 'utf8');
  }

  const rewritten = rewritePlaylistWithToken(content, `/api/hls/${movieId}`, token);
  res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
  res.setHeader('Cache-Control', movie.videoType === 'live' ? 'no-cache, no-store' : 'private, max-age=60');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(200).send(rewritten);
});

export const getHlsAsset = asyncHandler(async (req, res) => {
  const { movieId } = req.params;
  const relativeAsset = req.params[0];
  if (!relativeAsset || relativeAsset.includes('..') || relativeAsset.includes('\0')) {
    throw new ApiError(403, 'Invalid HLS asset path');
  }

  const movie = await Movie.findById(movieId).lean();
  if (!movie || (!movie.isPublished && req.user?.role !== 'admin')) {
    throw new ApiError(404, 'Movie not found');
  }

  const baseDir = movie.videoType === 'live' ? `live/${movieId}` : `hls/${movieId}`;
  const normalizedAsset = relativeAsset.replace(/^\/+/, '').replace(/\\/g, '/');
  const storageKey = `${baseDir}/${normalizedAsset}`;
  const token = extractTokenFromRequest(req);

  if (normalizedAsset.endsWith('.m3u8')) {
    let content;
    if (isS3Enabled()) {
      const stream = await createMediaStream(storageKey);
      const chunks = [];
      for await (const chunk of stream) {
        chunks.push(chunk);
      }
      content = Buffer.concat(chunks).toString('utf8');
    } else {
      const safePath = resolveSafeMediaPath(storageKey);
      if (!fs.existsSync(safePath)) {
        throw new ApiError(404, 'HLS variant playlist not found');
      }
      content = await fs.promises.readFile(safePath, 'utf8');
    }

    const assetDir = path.posix.dirname(normalizedAsset);
    const prefix =
      assetDir && assetDir !== '.'
        ? `/api/hls/${movieId}/${assetDir}`
        : `/api/hls/${movieId}`;
    const rewritten = rewritePlaylistWithToken(content, prefix, token);
    res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    res.setHeader('Cache-Control', movie.videoType === 'live' ? 'no-cache, no-store' : 'private, max-age=60');
    return res.status(200).send(rewritten);
  }

  const metadata = await getMediaMetadata(storageKey);
  res.setHeader('Content-Type', getMimeTypeForFile(normalizedAsset));
  res.setHeader('Content-Length', String(metadata.size));
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const stream = await createMediaStream(storageKey);
  attachStreamCleanup(req, res, stream);
  return stream.pipe(res);
});
