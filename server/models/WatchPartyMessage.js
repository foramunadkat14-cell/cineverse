import mongoose from 'mongoose';

const watchPartyMessageSchema = new mongoose.Schema(
  {
    roomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'WatchParty',
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    senderName: {
      type: String,
      required: true,
      trim: true,
    },
    senderAvatar: {
      type: String,
      default: '',
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    messageType: {
      type: String,
      enum: ['chat', 'reaction', 'system'],
      default: 'chat',
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

watchPartyMessageSchema.index({ roomId: 1, createdAt: 1 });

export const WatchPartyMessage = mongoose.model('WatchPartyMessage', watchPartyMessageSchema);
