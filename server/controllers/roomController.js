import crypto from 'crypto';
import { Movie } from '../models/Movie.js';
import { WatchParty } from '../models/WatchParty.js';
import { WatchPartyMessage } from '../models/WatchPartyMessage.js';
import { ApiError } from '../utils/ApiError.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { asyncHandler } from '../utils/asyncHandler.js';

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i += 1) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

export const createRoom = asyncHandler(async (req, res) => {
  const { movieId, isPrivate = true } = req.body;

  const movie = await Movie.findById(movieId);
  if (!movie || !movie.isPublished) {
    throw new ApiError(404, 'Movie not found');
  }

  let roomCode = generateRoomCode();
  while (await WatchParty.exists({ roomCode })) {
    roomCode = generateRoomCode();
  }

  const room = await WatchParty.create({
    roomCode,
    hostId: req.user._id,
    movieId: movie._id,
    isPrivate,
    isActive: true,
    playbackStatus: 'paused',
    currentTime: 0,
    participants: [
      {
        userId: req.user._id,
        name: req.user.name,
        avatar: req.user.avatar || '',
        isOnline: true,
        joinedAt: new Date(),
      },
    ],
  });

  const populated = await WatchParty.findById(room._id)
    .populate('movieId')
    .populate('hostId', 'name email avatar');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Watch Party room created',
    data: { room: populated },
  });
});

export const getRoom = asyncHandler(async (req, res) => {
  const roomCode = req.params.roomCode.toUpperCase().trim();
  const room = await WatchParty.findOne({ roomCode, isActive: true })
    .populate('movieId')
    .populate('hostId', 'name email avatar');

  if (!room) {
    throw new ApiError(404, 'Watch Party room not found or has ended');
  }

  const messages = await WatchPartyMessage.find({ roomId: room._id })
    .sort({ createdAt: 1 })
    .limit(100)
    .lean();

  return sendSuccess(res, {
    data: { room, messages },
  });
});

export const joinRoom = asyncHandler(async (req, res) => {
  const roomCode = req.params.roomCode.toUpperCase().trim();
  const room = await WatchParty.findOne({ roomCode, isActive: true });

  if (!room) {
    throw new ApiError(404, 'Watch Party room not found or has ended');
  }

  const existingIndex = room.participants.findIndex(
    (p) => p.userId.toString() === req.user._id.toString()
  );

  if (existingIndex === -1) {
    room.participants.push({
      userId: req.user._id,
      name: req.user.name,
      avatar: req.user.avatar || '',
      isOnline: true,
      joinedAt: new Date(),
    });
  } else {
    room.participants[existingIndex].isOnline = true;
    room.participants[existingIndex].name = req.user.name;
  }

  await room.save();

  const populated = await WatchParty.findById(room._id)
    .populate('movieId')
    .populate('hostId', 'name email avatar');

  const messages = await WatchPartyMessage.find({ roomId: room._id })
    .sort({ createdAt: 1 })
    .limit(100)
    .lean();

  return sendSuccess(res, {
    message: 'Joined Watch Party room',
    data: { room: populated, messages },
  });
});
