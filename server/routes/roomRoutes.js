import { Router } from 'express';
import { createRoom, getRoom, joinRoom } from '../controllers/roomController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { createRoomSchema, validateBody } from '../utils/validators.js';

const router = Router();

router.use(authenticate);
router.post('/', validateBody(createRoomSchema), createRoom);
router.get('/:roomCode', getRoom);
router.post('/:roomCode/join', joinRoom);

export default router;
