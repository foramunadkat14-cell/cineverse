import { Router } from 'express';
import {
  getMovies,
  searchMovies,
  getFeaturedMovies,
  getTrendingMovies,
  getRecommendedMovies,
  getMoviesByGenre,
  getGenres,
  getMovieById,
} from '../controllers/movieController.js';
import { optionalAuth } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/', optionalAuth, getMovies);
router.get('/search', searchMovies);
router.get('/featured', getFeaturedMovies);
router.get('/trending', getTrendingMovies);
router.get('/recommended', getRecommendedMovies);
router.get('/genres', getGenres);
router.get('/genre/:genre', getMoviesByGenre);
router.get('/:id', optionalAuth, getMovieById);

export default router;
