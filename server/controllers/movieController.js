import mongoose from 'mongoose';
import { Movie } from '../models/Movie.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function buildSortOption(sort) {
  switch (sort) {
    case 'rating':
      return { rating: -1, viewsCount: -1 };
    case 'newest':
      return { releaseYear: -1, createdAt: -1 };
    case 'oldest':
      return { releaseYear: 1, createdAt: 1 };
    case 'title':
      return { title: 1 };
    case 'popular':
    default:
      return { viewsCount: -1, rating: -1, createdAt: -1 };
  }
}

export const getMovies = asyncHandler(async (req, res) => {
  const {
    page = 1,
    limit = 12,
    genre,
    year,
    minRating,
    sort = 'popular',
    q,
    includeUnpublished,
  } = req.query;

  const pageNum = Math.max(1, Number(page) || 1);
  const limitNum = Math.min(50, Math.max(1, Number(limit) || 12));
  const skip = (pageNum - 1) * limitNum;

  const filter = {};
  if (!(includeUnpublished === 'true' && req.user?.role === 'admin')) {
    filter.isPublished = true;
  }

  if (genre && genre !== 'All') {
    filter.genres = { $regex: new RegExp(`^${genre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };
  }

  if (year && year !== 'All') {
    filter.releaseYear = Number(year);
  }

  if (minRating) {
    filter.rating = { $gte: Number(minRating) };
  }

  if (q && q.trim()) {
    const safeRegex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { title: safeRegex },
      { description: safeRegex },
      { director: safeRegex },
      { cast: safeRegex },
      { genres: safeRegex },
    ];
  }

  const [movies, total] = await Promise.all([
    Movie.find(filter)
      .sort(buildSortOption(sort))
      .skip(skip)
      .limit(limitNum)
      .lean(),
    Movie.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    data: { movies },
    meta: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.ceil(total / limitNum) || 1,
    },
  });
});

export const searchMovies = asyncHandler(async (req, res) => {
  const q = (req.query.q || '').trim();
  const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 12));

  if (!q) {
    return sendSuccess(res, { data: { movies: [] } });
  }

  const safeRegex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const movies = await Movie.find({
    isPublished: true,
    $or: [
      { title: safeRegex },
      { description: safeRegex },
      { director: safeRegex },
      { cast: safeRegex },
      { genres: safeRegex },
    ],
  })
    .sort({ viewsCount: -1, rating: -1 })
    .limit(limit)
    .lean();

  return sendSuccess(res, {
    data: { movies },
  });
});

export const getFeaturedMovies = asyncHandler(async (req, res) => {
  let movies = await Movie.find({ isPublished: true, isFeatured: true })
    .sort({ updatedAt: -1 })
    .limit(5)
    .lean();

  if (movies.length === 0) {
    movies = await Movie.find({ isPublished: true })
      .sort({ rating: -1, viewsCount: -1 })
      .limit(5)
      .lean();
  }

  return sendSuccess(res, { data: { movies } });
});

export const getTrendingMovies = asyncHandler(async (req, res) => {
  const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 10));
  const movies = await Movie.find({ isPublished: true })
    .sort({ viewsCount: -1, rating: -1 })
    .limit(limit)
    .lean();

  return sendSuccess(res, { data: { movies } });
});

export const getRecommendedMovies = asyncHandler(async (req, res) => {
  const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 10));
  const movies = await Movie.find({ isPublished: true })
    .sort({ rating: -1, createdAt: -1 })
    .limit(limit)
    .lean();

  return sendSuccess(res, { data: { movies } });
});

export const getMoviesByGenre = asyncHandler(async (req, res) => {
  const { genre } = req.params;
  const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 12));
  const safeRegex = new RegExp(`^${genre.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

  const movies = await Movie.find({
    isPublished: true,
    genres: safeRegex,
  })
    .sort({ rating: -1, viewsCount: -1 })
    .limit(limit)
    .lean();

  return sendSuccess(res, { data: { genre, movies } });
});

export const getGenres = asyncHandler(async (req, res) => {
  const genres = await Movie.distinct('genres', { isPublished: true });
  return sendSuccess(res, {
    data: { genres: genres.sort((a, b) => a.localeCompare(b)) },
  });
});

export const getMovieById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const query = mongoose.Types.ObjectId.isValid(id) ? { _id: id } : { slug: id.toLowerCase() };

  const movie = await Movie.findOne(query).lean();
  if (!movie || (!movie.isPublished && req.user?.role !== 'admin')) {
    throw new ApiError(404, 'Movie not found');
  }

  const similarMovies = await Movie.find({
    _id: { $ne: movie._id },
    isPublished: true,
    genres: { $in: movie.genres },
  })
    .sort({ rating: -1, viewsCount: -1 })
    .limit(8)
    .lean();

  return sendSuccess(res, {
    data: {
      movie,
      similarMovies,
    },
  });
});
