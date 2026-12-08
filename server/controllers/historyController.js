import { Movie } from '../models/Movie.js';
import { WatchHistory } from '../models/WatchHistory.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getHistory = asyncHandler(async (req, res) => {
  const history = await WatchHistory.find({ userId: req.user._id })
    .populate('movieId')
    .sort({ updatedAt: -1 })
    .lean();

  const validHistory = history.filter((item) => item.movieId && item.movieId.isPublished);

  return sendSuccess(res, {
    data: {
      history: validHistory,
    },
  });
});

export const upsertHistory = asyncHandler(async (req, res) => {
  const { movieId } = req.params;
  const { currentTime, duration: bodyDuration } = req.body;

  const movie = await Movie.findById(movieId);
  if (!movie) {
    throw new ApiError(404, 'Movie not found');
  }

  const effectiveDuration = bodyDuration || movie.duration || 1;
  const clampedTime = Math.min(Math.max(0, Number(currentTime) || 0), effectiveDuration);
  const progressPercentage = Math.min(
    100,
    Math.round((clampedTime / effectiveDuration) * 100)
  );
  const completed = progressPercentage >= 92;

  const existing = await WatchHistory.findOne({
    userId: req.user._id,
    movieId: movie._id,
  });

  if (!existing) {
    await Movie.findByIdAndUpdate(movie._id, { $inc: { viewsCount: 1 } });
  }

  const entry = await WatchHistory.findOneAndUpdate(
    { userId: req.user._id, movieId: movie._id },
    {
      currentTime: clampedTime,
      duration: effectiveDuration,
      progressPercentage,
      completed,
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
    }
  ).populate('movieId');

  return sendSuccess(res, {
    message: 'Watch progress saved',
    data: { entry },
  });
});

export const deleteHistory = asyncHandler(async (req, res) => {
  const { movieId } = req.params;
  await WatchHistory.findOneAndDelete({
    userId: req.user._id,
    movieId,
  });

  return sendSuccess(res, {
    message: 'Watch history entry removed',
  });
});
