import fs from 'fs';
import http from 'http';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.USE_IN_MEMORY_DB = 'true';

import { connectDB, disconnectDB } from '../config/db.js';
import { createApp } from '../app.js';
import { initWatchPartySocket } from '../sockets/watchPartySocket.js';
import { seedDatabaseIfEmpty } from '../services/seedService.js';
import { User } from '../models/User.js';
import { Movie } from '../models/Movie.js';
import { resolveSafeMediaPath } from '../services/storageService.js';
import { parseByteRange } from '../services/rangeParser.js';

let app;
let httpServer;
let baseUrl;
let adminToken;
let viewerToken;
let guestToken;
let mp4Movie;
let hlsMovie;

beforeAll(async () => {
  await connectDB();
  await seedDatabaseIfEmpty({ force: true });

  app = createApp();
  httpServer = http.createServer(app);
  initWatchPartySocket(httpServer);

  await new Promise((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => {
      const addr = httpServer.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  const adminLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'admin@cineverse.demo', password: 'Admin@1234' });
  adminToken = adminLogin.body.data.token;

  const viewerLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'viewer@cineverse.demo', password: 'Viewer@1234' });
  viewerToken = viewerLogin.body.data.token;

  const guestLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'guest@cineverse.demo', password: 'Guest@1234' });
  guestToken = guestLogin.body.data.token;

  mp4Movie = await Movie.findOne({ videoType: 'mp4' }).lean();
  hlsMovie = await Movie.findOne({ slug: 'orbital-horizon-demo' }).lean();
});

afterAll(async () => {
  if (httpServer) {
    await new Promise((resolve) => httpServer.close(resolve));
  }
  await disconnectDB();
});

describe('1. Authentication & Security', () => {
  it('registers a new user, hashes password in DB, and returns JWT', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'QA Tester',
      email: 'qa.tester@cineverse.demo',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toBeTruthy();
    expect(res.body.data.user.password).toBeUndefined();
    expect(res.headers['set-cookie']?.some((c) => c.includes('cineverse_token='))).toBe(true);

    const dbUser = await User.findOne({ email: 'qa.tester@cineverse.demo' }).select('+password');
    expect(dbUser.password).not.toBe('Password123!');
    expect(dbUser.password.startsWith('$2')).toBe(true);
  });

  it('rejects invalid login and unauthenticated /me access', async () => {
    const badLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'viewer@cineverse.demo', password: 'WrongPassword' });
    expect(badLogin.status).toBe(401);

    const unauthMe = await request(app).get('/api/auth/me');
    expect(unauthMe.status).toBe(401);
  });

  it('enforces role-based authorization on admin routes', async () => {
    const viewerAttempt = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(viewerAttempt.status).toBe(403);

    const adminAttempt = await request(app)
      .get('/api/admin/dashboard')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminAttempt.status).toBe(200);
    expect(adminAttempt.body.data.stats.totalMovies).toBeGreaterThanOrEqual(8);
  });
});

describe('2. Movie Catalog, Watchlist, History & Admin CRUD', () => {
  it('supports search, genre filtering, sorting, and pagination', async () => {
    const res = await request(app).get('/api/movies?genre=Sci-Fi&sort=rating&page=1&limit=5');
    expect(res.status).toBe(200);
    expect(res.body.data.movies.length).toBeGreaterThan(0);
    expect(res.body.meta.page).toBe(1);

    const search = await request(app).get('/api/movies/search?q=Orbital');
    expect(search.status).toBe(200);
    expect(search.body.data.movies.some((m) => m.title.includes('Orbital'))).toBe(true);
  });

  it('manages persistent watchlist and watch history', async () => {
    const addRes = await request(app)
      .post(`/api/watchlist/${mp4Movie._id}`)
      .set('Authorization', `Bearer ${guestToken}`);
    expect(addRes.status).toBe(200);
    expect(addRes.body.data.watchlist.some((m) => m._id === mp4Movie._id.toString())).toBe(true);

    const histRes = await request(app)
      .put(`/api/history/${mp4Movie._id}`)
      .set('Authorization', `Bearer ${guestToken}`)
      .send({ currentTime: 12, duration: 24 });
    expect(histRes.status).toBe(200);
    expect(histRes.body.data.entry.progressPercentage).toBe(50);

    const delHist = await request(app)
      .delete(`/api/history/${mp4Movie._id}`)
      .set('Authorization', `Bearer ${guestToken}`);
    expect(delHist.status).toBe(200);
  });

  it('allows admin to create, update, and delete a movie', async () => {
    const createRes = await request(app)
      .post('/api/admin/movies')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'QA Verification Film',
        description: 'Automated test feature entry for CineVerse catalog CRUD.',
        posterUrl: '/uploads/posters/orbital-horizon-demo.svg',
        backdropUrl: '/uploads/backdrops/orbital-horizon-demo.svg',
        genres: ['Action', 'Sci-Fi'],
        releaseYear: 2026,
        duration: 120,
        rating: 8.9,
        videoType: 'mp4',
        videoStorageKey: 'samples/sample-orbital.mp4',
      });
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.data.movie._id;

    const updateRes = await request(app)
      .put(`/api/admin/movies/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ title: 'QA Verification Film v2' });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.movie.title).toBe('QA Verification Film v2');

    const delRes = await request(app)
      .delete(`/api/admin/movies/${createdId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delRes.status).toBe(200);
  });
});

describe('3. HTTP Byte-Range Video Streaming Engine', () => {
  it('blocks path traversal attempts in storageService', () => {
    expect(() => resolveSafeMediaPath('../../etc/passwd')).toThrow();
    expect(() => resolveSafeMediaPath('samples/../../server.js')).toThrow();
  });

  it('rejects unauthenticated stream requests', async () => {
    const res = await request(app).get(`/api/stream/${mp4Movie._id}`);
    expect(res.status).toBe(401);
  });

  it('handles HEAD, 206 normal/open-ended/suffix ranges, and 416 invalid ranges', async () => {
    const safePath = resolveSafeMediaPath(mp4Movie.videoStorageKey);
    const fileStat = await fs.promises.stat(safePath);
    const fileSize = fileStat.size;

    const headRes = await request(app)
      .head(`/api/stream/${mp4Movie._id}`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(headRes.status).toBe(200);
    expect(headRes.headers['accept-ranges']).toBe('bytes');
    expect(Number(headRes.headers['content-length'])).toBe(fileSize);

    // Closed range
    const closedRes = await request(app)
      .get(`/api/stream/${mp4Movie._id}`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .set('Range', 'bytes=0-1023');
    expect(closedRes.status).toBe(206);
    expect(closedRes.headers['content-range']).toBe(`bytes 0-1023/${fileSize}`);
    expect(Number(closedRes.headers['content-length'])).toBe(1024);

    // Open-ended range (capped at <= 1 MB)
    const openRes = await request(app)
      .get(`/api/stream/${mp4Movie._id}`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .set('Range', 'bytes=1024-');
    expect(openRes.status).toBe(206);
    expect(Number(openRes.headers['content-length'])).toBeLessThanOrEqual(1024 * 1024);
    expect(openRes.headers['content-range']).toMatch(new RegExp(`^bytes 1024-\\d+/${fileSize}$`));

    // Suffix range
    const suffixRes = await request(app)
      .get(`/api/stream/${mp4Movie._id}`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .set('Range', 'bytes=-512');
    expect(suffixRes.status).toBe(206);
    expect(Number(suffixRes.headers['content-length'])).toBe(512);

    // Invalid 416 range
    const invalidRes = await request(app)
      .get(`/api/stream/${mp4Movie._id}`)
      .set('Authorization', `Bearer ${viewerToken}`)
      .set('Range', `bytes=${fileSize + 5000}-`);
    expect(invalidRes.status).toBe(416);
    expect(invalidRes.headers['content-range']).toBe(`bytes */${fileSize}`);

    // Unit check for rangeParser
    expect(parseByteRange('bytes=50-10', 1000).valid).toBe(false);
    expect(parseByteRange('bytes=-0', 1000).valid).toBe(false);
  });
});

describe('4. Adaptive HLS Manifest & Segment Delivery', () => {
  it('delivers authenticated master.m3u8, variant playlists, and .ts segments', async () => {
    const masterRes = await request(app)
      .get(`/api/hls/${hlsMovie._id}/manifest?token=${encodeURIComponent(viewerToken)}`);
    expect(masterRes.status).toBe(200);
    expect(masterRes.headers['content-type']).toContain('mpegurl');
    expect(masterRes.text).toContain('480p/playlist.m3u8');
    expect(masterRes.text).toContain('720p/playlist.m3u8');
    expect(masterRes.text).toContain('1080p/playlist.m3u8');

    const variantRes = await request(app)
      .get(`/api/hls/${hlsMovie._id}/480p/playlist.m3u8`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(variantRes.status).toBe(200);
    expect(variantRes.text).toContain('seg_000.ts');

    const segRes = await request(app)
      .get(`/api/hls/${hlsMovie._id}/480p/seg_000.ts`)
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(segRes.status).toBe(200);
    expect(Number(segRes.headers['content-length'])).toBeGreaterThan(1000);
  });
});

describe('5. Socket.IO Watch Party Synchronization & Permissions', () => {
  it('syncs host play/pause/seek/chat/reactions and blocks non-host control', async () => {
    const createRoomRes = await request(app)
      .post('/api/rooms')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ movieId: mp4Movie._id, isPrivate: true });
    expect(createRoomRes.status).toBe(201);
    const roomCode = createRoomRes.body.data.room.roomCode;

    const hostSocket = ioClient(baseUrl, {
      auth: { token: viewerToken },
      transports: ['websocket'],
    });
    const guestSocket = ioClient(baseUrl, {
      auth: { token: guestToken },
      transports: ['websocket'],
    });

    await Promise.all([
      new Promise((resolve) => hostSocket.on('connect', resolve)),
      new Promise((resolve) => guestSocket.on('connect', resolve)),
    ]);

    await new Promise((resolve) => hostSocket.emit('room:join', { roomCode }, resolve));
    await new Promise((resolve) => guestSocket.emit('room:join', { roomCode }, resolve));

    // Host broadcasts play -> Guest receives playback:play
    const playPromise = new Promise((resolve) => guestSocket.once('playback:play', resolve));
    hostSocket.emit('playback:play', { roomCode, currentTime: 8.5 });
    const playPayload = await playPromise;
    expect(playPayload.currentTime).toBe(8.5);

    // Non-host attempts seek -> rejected with party:error
    const errPromise = new Promise((resolve) => guestSocket.once('party:error', resolve));
    guestSocket.emit('playback:seek', { roomCode, currentTime: 20 });
    const errPayload = await errPromise;
    expect(errPayload.message.toLowerCase()).toContain('host');

    // Chat message broadcast
    const chatPromise = new Promise((resolve) => guestSocket.once('chat:message', resolve));
    hostSocket.emit('chat:message', { roomCode, message: 'Hello Watch Party!' });
    const chatPayload = await chatPromise;
    expect(chatPayload.message).toBe('Hello Watch Party!');

    // Emoji reaction broadcast
    const reactionPromise = new Promise((resolve) => hostSocket.once('reaction:send', resolve));
    guestSocket.emit('reaction:send', { roomCode, emoji: '🔥' });
    const reactionPayload = await reactionPromise;
    expect(reactionPayload.emoji).toBe('🔥');

    hostSocket.disconnect();
    guestSocket.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 150));
  });
});
