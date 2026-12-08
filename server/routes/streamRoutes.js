import { Router } from 'express';
import {
  streamMovie,
  getHlsManifest,
  getHlsAsset,
} from '../controllers/streamController.js';
import { authenticate } from '../middleware/authMiddleware.js';

const router = Router();

router.head('/stream/:movieId', authenticate, streamMovie);
router.get('/stream/:movieId', authenticate, streamMovie);
router.get('/hls/:movieId/manifest', authenticate, getHlsManifest);
router.get('/hls/:movieId/*', authenticate, getHlsAsset);

export default router;
