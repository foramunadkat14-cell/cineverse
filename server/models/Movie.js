import mongoose from 'mongoose';

const subtitleSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    language: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
  },
  { _id: false }
);

const movieSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Movie title is required'],
      trim: true,
      maxlength: [160, 'Title cannot exceed 160 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Movie slug is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    description: {
      type: String,
      required: [true, 'Movie description is required'],
      trim: true,
      maxlength: [3000, 'Description cannot exceed 3000 characters'],
    },
    posterUrl: {
      type: String,
      required: [true, 'Poster URL is required'],
      trim: true,
    },
    backdropUrl: {
      type: String,
      required: [true, 'Backdrop URL is required'],
      trim: true,
    },
    genres: {
      type: [String],
      required: [true, 'At least one genre is required'],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'At least one genre must be specified',
      },
      index: true,
    },
    releaseYear: {
      type: Number,
      required: [true, 'Release year is required'],
      min: [1888, 'Invalid release year'],
      max: [2100, 'Invalid release year'],
      index: true,
    },
    duration: {
      type: Number,
      required: [true, 'Duration in seconds is required'],
      min: [1, 'Duration must be positive'],
    },
    rating: {
      type: Number,
      default: 7.5,
      min: [0, 'Rating cannot be below 0'],
      max: [10, 'Rating cannot exceed 10'],
      index: true,
    },
    cast: {
      type: [String],
      default: [],
    },
    director: {
      type: String,
      default: 'CineVerse Studio',
      trim: true,
    },
    videoType: {
      type: String,
      enum: ['mp4', 'hls', 'live'],
      default: 'mp4',
    },
    videoStorageKey: {
      type: String,
      default: '',
      trim: true,
    },
    hlsManifestUrl: {
      type: String,
      default: '',
      trim: true,
    },
    subtitles: {
      type: [subtitleSchema],
      default: [],
    },
    isFeatured: {
      type: Boolean,
      default: false,
      index: true,
    },
    isPublished: {
      type: Boolean,
      default: true,
      index: true,
    },
    isSampleDemo: {
      type: Boolean,
      default: false,
    },
    transcodingStatus: {
      type: String,
      enum: ['none', 'pending', 'processing', 'ready', 'failed'],
      default: 'none',
    },
    transcodingError: {
      type: String,
      default: '',
    },
    viewsCount: {
      type: Number,
      default: 0,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

movieSchema.index(
  { title: 'text', description: 'text', director: 'text', cast: 'text', genres: 'text' },
  { weights: { title: 10, genres: 5, director: 3, cast: 2, description: 1 } }
);
movieSchema.index({ isPublished: 1, genres: 1, releaseYear: -1 });
movieSchema.index({ isPublished: 1, rating: -1 });
movieSchema.index({ isPublished: 1, viewsCount: -1 });

export const Movie = mongoose.model('Movie', movieSchema);
