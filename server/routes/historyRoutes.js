import { Router } from 'express';
import {
  getHistory,
  upsertHistory,
  deleteHistory,
} from '../controllers/historyController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { historyUpsertSchema, validateBody } from '../utils/validators.js';

const router = Router();

router.use(authenticate);
router.get('/', getHistory);
router.put('/:movieId', validateBody(historyUpsertSchema), upsertHistory);
router.delete('/:movieId', deleteHistory);

export default router;
