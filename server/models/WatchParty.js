import mongoose from 'mongoose';

const participantSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: { type: String, required: true },
    avatar: { type: String, default: '' },
    isOnline: { type: Boolean, default: true },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const watchPartySchema = new mongoose.Schema(
  {
    roomCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    hostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    movieId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Movie',
      required: true,
    },
    participants: {
      type: [participantSchema],
      default: [],
    },
    playbackStatus: {
      type: String,
      enum: ['playing', 'paused'],
      default: 'paused',
    },
    currentTime: {
      type: Number,
      default: 0,
      min: 0,
    },
    playbackRate: {
      type: Number,
      default: 1,
    },
    lastSyncAt: {
      type: Date,
      default: Date.now,
    },
    isPrivate: {
      type: Boolean,
      default: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const WatchParty = mongoose.model('WatchParty', watchPartySchema);
