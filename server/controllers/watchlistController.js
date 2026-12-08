import { User } from '../models/User.js';
import { Movie } from '../models/Movie.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getWatchlist = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: 'watchlist',
    match: { isPublished: true },
  });

  return sendSuccess(res, {
    data: {
      watchlist: user?.watchlist || [],
    },
  });
});

export const addToWatchlist = asyncHandler(async (req, res) => {
  const { movieId } = req.params;
  const movie = await Movie.findById(movieId);
  if (!movie || !movie.isPublished) {
    throw new ApiError(404, 'Movie not found');
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $addToSet: { watchlist: movie._id } },
    { new: true }
  ).populate('watchlist');

  return sendSuccess(res, {
    message: 'Added to watchlist',
    data: { watchlist: user.watchlist },
  });
});

export const removeFromWatchlist = asyncHandler(async (req, res) => {
  const { movieId } = req.params;

  const user = await User.findByIdAndUpdate(
    req.user._id,
    { $pull: { watchlist: movieId } },
    { new: true }
  ).populate('watchlist');

  return sendSuccess(res, {
    message: 'Removed from watchlist',
    data: { watchlist: user.watchlist },
  });
});
