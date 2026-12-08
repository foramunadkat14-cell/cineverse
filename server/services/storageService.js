import fs from 'fs';
import path from 'path';
import { S3Client, GetObjectCommand, HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../config/env.js';
import { MEDIA_ROOT } from '../middleware/uploadMiddleware.js';
import { ApiError } from '../utils/ApiError.js';

let s3Client = null;

function getS3Client() {
  if (!s3Client && env.storageDriver === 's3') {
    s3Client = new S3Client({
      region: env.storageRegion || 'auto',
      endpoint: env.storageEndpoint || undefined,
      forcePathStyle: Boolean(env.storageEndpoint),
      credentials: {
        accessKeyId: env.storageAccessKey,
        secretAccessKey: env.storageSecretKey,
      },
    });
  }
  return s3Client;
}

export function isS3Enabled() {
  return (
    env.storageDriver === 's3' &&
    Boolean(env.storageBucket && env.storageAccessKey && env.storageSecretKey)
  );
}

/**
 * Resolves a storage key safely inside MEDIA_ROOT, blocking path traversal
 * and null-byte injection.
 */
export function resolveSafeMediaPath(storageKey) {
  if (!storageKey || typeof storageKey !== 'string') {
    throw new ApiError(400, 'Invalid media storage key');
  }
  if (storageKey.includes('\0')) {
    throw new ApiError(400, 'Invalid characters in storage key');
  }

  const normalizedKey = storageKey.replace(/^\/+/, '').replace(/\\/g, '/');
  const resolvedRoot = path.resolve(MEDIA_ROOT);
  const resolvedTarget = path.resolve(resolvedRoot, normalizedKey);

  if (
    resolvedTarget !== resolvedRoot &&
    !resolvedTarget.startsWith(resolvedRoot + path.sep)
  ) {
    throw new ApiError(403, 'Access denied: invalid media path');
  }

  return resolvedTarget;
}

export function getMimeTypeForFile(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.mp4':
      return 'video/mp4';
    case '.webm':
      return 'video/webm';
    case '.m3u8':
      return 'application/vnd.apple.mpegurl';
    case '.ts':
      return 'video/mp2t';
    case '.m4s':
      return 'video/iso.segment';
    case '.vtt':
      return 'text/vtt';
    default:
      return 'application/octet-stream';
  }
}

export async function getMediaMetadata(storageKey) {
  if (isS3Enabled()) {
    const client = getS3Client();
    try {
      const head = await client.send(
        new HeadObjectCommand({
          Bucket: env.storageBucket,
          Key: storageKey,
        })
      );
      return {
        driver: 's3',
        size: Number(head.ContentLength || 0),
        contentType: head.ContentType || getMimeTypeForFile(storageKey),
      };
    } catch (err) {
      if (err.$metadata?.httpStatusCode === 404 || err.name === 'NotFound') {
        throw new ApiError(404, 'Video media file not found in object storage');
      }
      throw new ApiError(502, 'Failed to read media metadata from storage');
    }
  }

  const safePath = resolveSafeMediaPath(storageKey);
  try {
    const stat = await fs.promises.stat(safePath);
    if (!stat.isFile()) {
      throw new ApiError(404, 'Video media object is not a regular file');
    }
    return {
      driver: 'local',
      filePath: safePath,
      size: stat.size,
      contentType: getMimeTypeForFile(safePath),
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err.code === 'ENOENT') {
      throw new ApiError(404, 'Video media file not found');
    }
    throw err;
  }
}

export async function createMediaStream(storageKey, { start, end } = {}) {
  if (isS3Enabled()) {
    const client = getS3Client();
    const rangeHeader =
      typeof start === 'number' && typeof end === 'number'
        ? `bytes=${start}-${end}`
        : undefined;

    const response = await client.send(
      new GetObjectCommand({
        Bucket: env.storageBucket,
        Key: storageKey,
        Range: rangeHeader,
      })
    );
    return response.Body;
  }

  const safePath = resolveSafeMediaPath(storageKey);
  const options =
    typeof start === 'number' && typeof end === 'number'
      ? { start, end, highWaterMark: 64 * 1024 }
      : { highWaterMark: 64 * 1024 };

  return fs.createReadStream(safePath, options);
}

export async function getSignedMediaUrl(storageKey, expiresIn = 300) {
  if (!isS3Enabled()) return null;
  const client = getS3Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: env.storageBucket,
      Key: storageKey,
    }),
    { expiresIn }
  );
}

export async function uploadObject(storageKey, body, contentType) {
  if (isS3Enabled()) {
    const client = getS3Client();
    await client.send(
      new PutObjectCommand({
        Bucket: env.storageBucket,
        Key: storageKey,
        Body: body,
        ContentType: contentType,
      })
    );
    return { driver: 's3', storageKey };
  }

  const safePath = resolveSafeMediaPath(storageKey);
  await fs.promises.mkdir(path.dirname(safePath), { recursive: true });
  await fs.promises.writeFile(safePath, body);
  return { driver: 'local', storageKey, filePath: safePath };
}
