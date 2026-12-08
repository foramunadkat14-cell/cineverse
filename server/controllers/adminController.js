import path from 'path';
import { Movie } from '../models/Movie.js';
import { User } from '../models/User.js';
import { WatchHistory } from '../models/WatchHistory.js';
import { WatchParty } from '../models/WatchParty.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  getLiveIngestStatus,
  startLiveChannelIngest,
  stopLiveChannelIngest,
  transcodeToHLS,
} from '../services/hlsService.js';

function slugifyTitle(title) {
  return title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export const getDashboardStats = asyncHandler(async (req, res) => {
  const [
    totalUsers,
    totalMovies,
    totalWatchSessions,
    activeWatchParties,
    topMovies,
    recentActivity,
    genreStats,
  ] = await Promise.all([
    User.countDocuments(),
    Movie.countDocuments(),
    WatchHistory.countDocuments(),
    WatchParty.countDocuments({ isActive: true }),
    Movie.find().sort({ viewsCount: -1, rating: -1 }).limit(5).lean(),
    WatchHistory.find()
      .populate('userId', 'name email avatar')
      .populate('movieId', 'title posterUrl videoType')
      .sort({ updatedAt: -1 })
      .limit(12)
      .lean(),
    Movie.aggregate([
      { $unwind: '$genres' },
      { $group: { _id: '$genres', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
  ]);

  return sendSuccess(res, {
    data: {
      stats: {
        totalUsers,
        totalMovies,
        totalWatchSessions,
        activeWatchParties,
      },
      topMovies,
      recentActivity,
      genreStats: genreStats.map((g) => ({ genre: g._id, count: g.count })),
    },
  });
});

export const createMovie = asyncHandler(async (req, res) => {
  const payload = { ...req.body };
  if (!payload.slug) {
    payload.slug = `${slugifyTitle(payload.title)}-${Date.now().toString(36)}`;
  } else {
    payload.slug = slugifyTitle(payload.slug);
  }

  const movie = await Movie.create(payload);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Movie created successfully',
    data: { movie },
  });
});

export const updateMovie = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const updates = { ...req.body };
  if (updates.slug) {
    updates.slug = slugifyTitle(updates.slug);
  }

  const movie = await Movie.findByIdAndUpdate(id, updates, {
    new: true,
    runValidators: true,
  });

  if (!movie) {
    throw new ApiError(404, 'Movie not found');
  }

  return sendSuccess(res, {
    message: 'Movie updated successfully',
    data: { movie },
  });
});

export const deleteMovie = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const movie = await Movie.findByIdAndDelete(id);
  if (!movie) {
    throw new ApiError(404, 'Movie not found');
  }

  await Promise.all([
    WatchHistory.deleteMany({ movieId: id }),
    User.updateMany({ watchlist: id }, { $pull: { watchlist: id } }),
  ]);

  return sendSuccess(res, {
    message: 'Movie deleted successfully',
  });
});

export const getAdminUsers = asyncHandler(async (req, res) => {
  const users = await User.find().sort({ createdAt: -1 }).lean();
  return sendSuccess(res, {
    data: { users },
  });
});

export const updateUserRole = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { role } = req.body;
  if (!['user', 'admin'].includes(role)) {
    throw new ApiError(400, 'Role must be user or admin');
  }
  const user = await User.findByIdAndUpdate(id, { role }, { new: true });
  if (!user) {
    throw new ApiError(404, 'User not found');
  }
  return sendSuccess(res, {
    message: 'User role updated',
    data: { user },
  });
});

export const uploadPosterOrBackdrop = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'No image file provided');
  }
  const fileUrl = `/uploads/custom/${req.file.filename}`;
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Image uploaded successfully',
    data: { url: fileUrl, filename: req.file.filename },
  });
});

export const uploadVideoSource = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'No video file provided');
  }
  const storageKey = path.posix.join('generated', req.file.filename);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Video file uploaded successfully',
    data: {
      storageKey,
      filename: req.file.filename,
      size: req.file.size,
    },
  });
});

export const triggerHlsTranscode = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const movie = await Movie.findById(id);
  if (!movie) {
    throw new ApiError(404, 'Movie not found');
  }
  if (!movie.videoStorageKey) {
    throw new ApiError(400, 'Movie must have a videoStorageKey MP4 source before transcoding to HLS');
  }

  movie.transcodingStatus = 'pending';
  await movie.save();

  // Run async transcode job so HTTP response returns immediately while updating Movie status
  transcodeToHLS({
    movieId: movie._id,
    inputStorageKey: movie.videoStorageKey,
  }).catch((err) => {
    console.error(`[HLS Transcode Error] movie=${movie._id}:`, err.message);
  });

  return sendSuccess(res, {
    statusCode: 202,
    message: 'Adaptive HLS transcoding job started (480p, 720p, 1080p)',
    data: {
      movieId: movie._id,
      transcodingStatus: 'pending',
    },
  });
});

export const manageLiveChannel = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { action, ingestUrl } = req.body;

  const movie = await Movie.findById(id);
  if (!movie) {
    throw new ApiError(404, 'Channel movie entry not found');
  }

  if (action === 'start') {
    if (!ingestUrl) {
      throw new ApiError(400, 'ingestUrl (RTMP/SRT/stream input) is required to start live ingest');
    }
    const result = await startLiveChannelIngest({ movieId: movie._id, ingestUrl });
    return sendSuccess(res, { message: 'Live channel ingest started', data: result });
  }

  if (action === 'stop') {
    const stopped = stopLiveChannelIngest(movie._id);
    return sendSuccess(res, {
      message: stopped ? 'Live ingest stopped' : 'Live ingest was not running',
      data: { status: getLiveIngestStatus(movie._id) },
    });
  }

  return sendSuccess(res, {
    data: { status: getLiveIngestStatus(movie._id) },
  });
});
