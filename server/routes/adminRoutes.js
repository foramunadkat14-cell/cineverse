import { Router } from 'express';
import {
  getDashboardStats,
  createMovie,
  updateMovie,
  deleteMovie,
  getAdminUsers,
  updateUserRole,
  uploadPosterOrBackdrop,
  uploadVideoSource,
  triggerHlsTranscode,
  manageLiveChannel,
} from '../controllers/adminController.js';
import { authenticate, authorizeRoles } from '../middleware/authMiddleware.js';
import { uploadImage, uploadVideo } from '../middleware/uploadMiddleware.js';
import {
  movieCreateSchema,
  movieUpdateSchema,
  validateBody,
} from '../utils/validators.js';

const router = Router();

router.use(authenticate, authorizeRoles('admin'));

router.get('/dashboard', getDashboardStats);
router.get('/users', getAdminUsers);
router.put('/users/:id/role', updateUserRole);
router.post('/movies', validateBody(movieCreateSchema), createMovie);
router.put('/movies/:id', validateBody(movieUpdateSchema), updateMovie);
router.delete('/movies/:id', deleteMovie);
router.post('/movies/:id/transcode', triggerHlsTranscode);
router.post('/movies/:id/live', manageLiveChannel);
router.post('/upload/image', uploadImage.single('file'), uploadPosterOrBackdrop);
router.post('/upload/video', uploadVideo.single('file'), uploadVideoSource);

export default router;
