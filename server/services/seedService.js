import fs from 'fs';
import path from 'path';
import { User } from '../models/User.js';
import { Movie } from '../models/Movie.js';
import { WatchHistory } from '../models/WatchHistory.js';
import { MEDIA_ROOT } from '../middleware/uploadMiddleware.js';
import {
  DEMO_MOVIE_DEFINITIONS,
  ensureDemoMediaAssets,
} from './demoMediaService.js';
import { transcodeToHLS } from './hlsService.js';

export async function ensureSampleHlsStreams() {
  await ensureDemoMediaAssets();
  const localHlsDemos = await Movie.find({
    isSampleDemo: true,
    videoType: 'hls',
    videoStorageKey: { $ne: '' },
  });

  for (const movie of localHlsDemos) {
    if (movie.hlsManifestUrl && /^https?:\/\//i.test(movie.hlsManifestUrl)) {
      continue;
    }
    const masterPath = path.join(MEDIA_ROOT, 'hls', movie._id.toString(), 'master.m3u8');
    if (!fs.existsSync(masterPath)) {
      await transcodeToHLS({
        movieId: movie._id,
        inputStorageKey: movie.videoStorageKey,
      });
    }
  }
}

export async function seedDatabaseIfEmpty({ force = false } = {}) {
  await ensureDemoMediaAssets();

  const existingMovies = await Movie.countDocuments();
  const existingUsers = await User.countDocuments();

  if (!force && existingMovies > 0 && existingUsers > 0) {
    return { skipped: true };
  }

  let admin = await User.findOne({ email: 'admin@cineverse.demo' });
  if (!admin) {
    admin = await User.create({
      name: 'CineVerse Admin',
      email: 'admin@cineverse.demo',
      password: 'Admin@1234',
      role: 'admin',
      avatar: 'https://api.dicebear.com/9.x/initials/svg?seed=CineVerse%20Admin',
    });
  }

  let viewer = await User.findOne({ email: 'viewer@cineverse.demo' });
  if (!viewer) {
    viewer = await User.create({
      name: 'Alex Rivera',
      email: 'viewer@cineverse.demo',
      password: 'Viewer@1234',
      role: 'user',
      avatar: 'https://api.dicebear.com/9.x/initials/svg?seed=Alex%20Rivera',
    });
  }

  let guest = await User.findOne({ email: 'guest@cineverse.demo' });
  if (!guest) {
    guest = await User.create({
      name: 'Maya Lin',
      email: 'guest@cineverse.demo',
      password: 'Guest@1234',
      role: 'user',
      avatar: 'https://api.dicebear.com/9.x/initials/svg?seed=Maya%20Lin',
    });
  }

  const createdMovies = [];
  for (const def of DEMO_MOVIE_DEFINITIONS) {
    let movie = await Movie.findOne({ slug: def.slug });
    const storageKey = `samples/${def.videoFile}`;
    if (!movie) {
      movie = await Movie.create({
        title: def.title,
        slug: def.slug,
        description: def.description,
        posterUrl: `/uploads/posters/${def.slug}.svg`,
        backdropUrl: `/uploads/backdrops/${def.slug}.svg`,
        genres: def.genres,
        releaseYear: def.releaseYear,
        duration: def.duration,
        rating: def.rating,
        cast: def.cast,
        director: def.director,
        videoType: def.videoType,
        videoStorageKey: storageKey,
        hlsManifestUrl: def.externalHlsUrl || '',
        subtitles: [
          {
            label: 'English (CC)',
            language: 'en',
            url: '/uploads/subtitles/sample-en.vtt',
          },
        ],
        isFeatured: def.isFeatured,
        isPublished: true,
        isSampleDemo: true,
        transcodingStatus: def.externalHlsUrl ? 'ready' : 'none',
        viewsCount: def.viewsCount,
      });
    }

    // Generate self-hosted multi-bitrate HLS (480p/720p/1080p) for local HLS demo movie
    if (def.videoType === 'hls' && !def.externalHlsUrl) {
      const masterPath = path.join(MEDIA_ROOT, 'hls', movie._id.toString(), 'master.m3u8');
      if (!fs.existsSync(masterPath)) {
        await transcodeToHLS({
          movieId: movie._id,
          inputStorageKey: storageKey,
        });
        movie = await Movie.findById(movie._id);
      } else if (!movie.hlsManifestUrl) {
        movie.hlsManifestUrl = `/api/hls/${movie._id}/manifest`;
        movie.transcodingStatus = 'ready';
        await movie.save();
      }
    }

    createdMovies.push(movie);
  }

  // Seed initial watchlist and continue-watching history for demo viewer
  if (viewer.watchlist.length === 0 && createdMovies.length >= 3) {
    viewer.watchlist = [createdMovies[0]._id, createdMovies[1]._id, createdMovies[5]._id];
    await viewer.save();
  }

  const historyCount = await WatchHistory.countDocuments({ userId: viewer._id });
  if (historyCount === 0 && createdMovies.length >= 2) {
    await WatchHistory.create([
      {
        userId: viewer._id,
        movieId: createdMovies[0]._id,
        currentTime: 10,
        duration: createdMovies[0].duration,
        progressPercentage: Math.round((10 / createdMovies[0].duration) * 100),
        completed: false,
      },
      {
        userId: viewer._id,
        movieId: createdMovies[1]._id,
        currentTime: 14,
        duration: createdMovies[1].duration,
        progressPercentage: Math.round((14 / createdMovies[1].duration) * 100),
        completed: false,
      },
    ]);
  }

  console.log(`[Seed] Seeded ${createdMovies.length} demo movies and 3 demo accounts.`);
  return { skipped: false, moviesCount: createdMovies.length };
}
