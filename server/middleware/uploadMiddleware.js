import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { ApiError } from '../utils/ApiError.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const UPLOADS_ROOT = path.resolve(__dirname, '../uploads');
export const CUSTOM_UPLOADS_DIR = path.join(UPLOADS_ROOT, 'custom');
export const MEDIA_ROOT = path.resolve(__dirname, '../media');

fs.mkdirSync(CUSTOM_UPLOADS_DIR, { recursive: true });
fs.mkdirSync(MEDIA_ROOT, { recursive: true });

const imageStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, CUSTOM_UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.svg'].includes(ext) ? ext : '.png';
    const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${safeExt}`;
    cb(null, unique);
  },
});

const allowedImageMimeTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/svg+xml',
]);

export const uploadImage = multer({
  storage: imageStorage,
  limits: {
    fileSize: 8 * 1024 * 1024, // 8 MB max for posters/backdrops
  },
  fileFilter: (req, file, cb) => {
    if (!allowedImageMimeTypes.has(file.mimetype)) {
      return cb(new ApiError(400, 'Only JPEG, PNG, WebP, and SVG images are allowed'));
    }
    return cb(null, true);
  },
});

const videoStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const generatedDir = path.join(MEDIA_ROOT, 'generated');
    fs.mkdirSync(generatedDir, { recursive: true });
    cb(null, generatedDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ['.mp4', '.mov', '.mkv', '.webm'].includes(ext) ? ext : '.mp4';
    const unique = `upload-${Date.now()}-${crypto.randomBytes(5).toString('hex')}${safeExt}`;
    cb(null, unique);
  },
});

export const uploadVideo = multer({
  storage: videoStorage,
  limits: {
    fileSize: 1024 * 1024 * 1024, // 1 GB max for local admin upload
  },
  fileFilter: (req, file, cb) => {
    const allowed = new Set(['video/mp4', 'video/webm', 'video/quicktime', 'video/x-matroska']);
    if (!allowed.has(file.mimetype)) {
      return cb(new ApiError(400, 'Only MP4, WebM, MOV, or MKV video files are supported'));
    }
    return cb(null, true);
  },
});
