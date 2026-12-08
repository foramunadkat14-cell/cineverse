import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { Movie } from '../models/Movie.js';
import { User } from '../models/User.js';
import { WatchParty } from '../models/WatchParty.js';
import { WatchPartyMessage } from '../models/WatchPartyMessage.js';

function parseCookies(cookieHeader = '') {
  const result = {};
  cookieHeader.split(';').forEach((part) => {
    const [k, ...v] = part.trim().split('=');
    if (k && v.length > 0) {
      result[k] = decodeURIComponent(v.join('='));
    }
  });
  return result;
}

function computeAuthoritativeTime(room) {
  const baseTime = Number(room.currentTime || 0);
  if (room.playbackStatus !== 'playing' || !room.lastSyncAt) {
    return baseTime;
  }
  const elapsedSeconds = Math.max(0, (Date.now() - new Date(room.lastSyncAt).getTime()) / 1000);
  return baseTime + elapsedSeconds * (room.playbackRate || 1);
}

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

function sanitizeRoomState(room) {
  return {
    roomId: room._id.toString(),
    roomCode: room.roomCode,
    hostId: room.hostId?._id ? room.hostId._id.toString() : room.hostId.toString(),
    movieId: room.movieId?._id ? room.movieId._id.toString() : room.movieId.toString(),
    playbackStatus: room.playbackStatus,
    currentTime: computeAuthoritativeTime(room),
    playbackRate: room.playbackRate || 1,
    serverTimestamp: Date.now(),
    participants: room.participants,
  };
}

export function initWatchPartySocket(httpServer) {
  const allowedOrigins = env.clientUrl.split(',').map((o) => o.trim()).filter(Boolean);

  const io = new Server(httpServer, {
    cors: {
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes(origin) || !env.isProd) {
          return cb(null, true);
        }
        return cb(new Error('CORS origin not allowed'));
      },
      credentials: true,
    },
    pingTimeout: 25000,
    pingInterval: 10000,
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie || '');
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace(/^Bearer\s+/i, '') ||
        cookies.cineverse_token;

      if (!token) {
        return next(new Error('Authentication required for Watch Party'));
      }

      const decoded = jwt.verify(token, env.jwtSecret);
      const user = await User.findById(decoded.sub).lean();
      if (!user) {
        return next(new Error('User not found'));
      }

      socket.user = {
        id: user._id.toString(),
        name: user.name,
        avatar: user.avatar || '',
        role: user.role,
      };
      return next();
    } catch {
      return next(new Error('Invalid or expired Watch Party token'));
    }
  });

  io.on('connection', (socket) => {
    socket.data.rooms = new Set();

    async function validateRoomMembership(roomCode) {
      const normalized = String(roomCode || '').toUpperCase().trim();
      const room = await WatchParty.findOne({ roomCode: normalized, isActive: true });
      if (!room) {
        socket.emit('party:error', { message: 'Room not found or inactive' });
        return null;
      }

      const isMember =
        room.hostId.toString() === socket.user.id ||
        room.participants.some((p) => p.userId.toString() === socket.user.id);

      if (!isMember) {
        socket.emit('party:error', { message: 'You are not a member of this Watch Party room' });
        return null;
      }
      return room;
    }

    socket.on('room:create', async ({ movieId, isPrivate = true } = {}, ack) => {
      try {
        const movie = await Movie.findById(movieId);
        if (!movie || !movie.isPublished) {
          const err = { ok: false, message: 'Movie not found' };
          if (typeof ack === 'function') ack(err);
          return socket.emit('party:error', err);
        }

        let roomCode = generateRoomCode();
        while (await WatchParty.exists({ roomCode })) {
          roomCode = generateRoomCode();
        }

        const room = await WatchParty.create({
          roomCode,
          hostId: socket.user.id,
          movieId: movie._id,
          isPrivate,
          isActive: true,
          playbackStatus: 'paused',
          currentTime: 0,
          participants: [
            {
              userId: socket.user.id,
              name: socket.user.name,
              avatar: socket.user.avatar,
              isOnline: true,
              joinedAt: new Date(),
            },
          ],
        });

        socket.join(room.roomCode);
        socket.data.rooms.add(room.roomCode);
        const state = sanitizeRoomState(room);
        socket.emit('room:state', state);
        if (typeof ack === 'function') ack({ ok: true, roomCode: room.roomCode, state });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, message: err.message });
      }
    });

    socket.on('room:join', async ({ roomCode } = {}, ack) => {
      try {
        const normalized = String(roomCode || '').toUpperCase().trim();
        const room = await WatchParty.findOne({ roomCode: normalized, isActive: true });
        if (!room) {
          const err = { ok: false, message: 'Watch Party room not found' };
          if (typeof ack === 'function') ack(err);
          return socket.emit('party:error', err);
        }

        const idx = room.participants.findIndex(
          (p) => p.userId.toString() === socket.user.id
        );
        if (idx === -1) {
          room.participants.push({
            userId: socket.user.id,
            name: socket.user.name,
            avatar: socket.user.avatar,
            isOnline: true,
            joinedAt: new Date(),
          });
        } else {
          room.participants[idx].isOnline = true;
          room.participants[idx].name = socket.user.name;
        }
        await room.save();

        socket.join(room.roomCode);
        socket.data.rooms.add(room.roomCode);

        const state = sanitizeRoomState(room);
        socket.emit('room:state', state);

        socket.to(room.roomCode).emit('participant:joined', {
          participant: {
            userId: socket.user.id,
            name: socket.user.name,
            avatar: socket.user.avatar,
            isOnline: true,
          },
          participants: room.participants,
        });

        if (typeof ack === 'function') ack({ ok: true, state });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, message: err.message });
      }
    });

    socket.on('room:leave', async ({ roomCode } = {}) => {
      const normalized = String(roomCode || '').toUpperCase().trim();
      if (!normalized) return;

      socket.leave(normalized);
      socket.data.rooms.delete(normalized);

      const room = await WatchParty.findOne({ roomCode: normalized, isActive: true });
      if (!room) return;

      const idx = room.participants.findIndex(
        (p) => p.userId.toString() === socket.user.id
      );
      if (idx !== -1) {
        room.participants[idx].isOnline = false;
        await room.save();
      }

      io.to(normalized).emit('participant:left', {
        userId: socket.user.id,
        name: socket.user.name,
        participants: room.participants,
      });
    });

    socket.on('playback:play', async ({ roomCode, currentTime } = {}) => {
      const room = await validateRoomMembership(roomCode);
      if (!room) return;

      if (room.hostId.toString() !== socket.user.id) {
        return socket.emit('party:error', {
          message: 'Only the Watch Party host can control playback',
        });
      }

      room.playbackStatus = 'playing';
      if (typeof currentTime === 'number' && currentTime >= 0) {
        room.currentTime = currentTime;
      }
      room.lastSyncAt = new Date();
      await room.save();

      io.to(room.roomCode).emit('playback:play', {
        currentTime: room.currentTime,
        playbackRate: room.playbackRate || 1,
        serverTimestamp: Date.now(),
        hostId: socket.user.id,
      });
    });

    socket.on('playback:pause', async ({ roomCode, currentTime } = {}) => {
      const room = await validateRoomMembership(roomCode);
      if (!room) return;

      if (room.hostId.toString() !== socket.user.id) {
        return socket.emit('party:error', {
          message: 'Only the Watch Party host can pause playback',
        });
      }

      room.playbackStatus = 'paused';
      if (typeof currentTime === 'number' && currentTime >= 0) {
        room.currentTime = currentTime;
      }
      room.lastSyncAt = new Date();
      await room.save();

      io.to(room.roomCode).emit('playback:pause', {
        currentTime: room.currentTime,
        serverTimestamp: Date.now(),
        hostId: socket.user.id,
      });
    });

    socket.on('playback:seek', async ({ roomCode, currentTime } = {}) => {
      const room = await validateRoomMembership(roomCode);
      if (!room) return;

      if (room.hostId.toString() !== socket.user.id) {
        return socket.emit('party:error', {
          message: 'Only the Watch Party host can seek playback',
        });
      }

      const safeTime = Math.max(0, Number(currentTime) || 0);
      room.currentTime = safeTime;
      room.lastSyncAt = new Date();
      await room.save();

      io.to(room.roomCode).emit('playback:seek', {
        currentTime: safeTime,
        playbackStatus: room.playbackStatus,
        serverTimestamp: Date.now(),
        hostId: socket.user.id,
      });
    });

    socket.on('playback:heartbeat', async ({ roomCode, currentTime, playbackStatus } = {}) => {
      const room = await validateRoomMembership(roomCode);
      if (!room) return;

      if (room.hostId.toString() !== socket.user.id) {
        return; // Ignore non-host heartbeat updates silently
      }

      if (typeof currentTime === 'number' && currentTime >= 0) {
        room.currentTime = currentTime;
      }
      if (playbackStatus === 'playing' || playbackStatus === 'paused') {
        room.playbackStatus = playbackStatus;
      }
      room.lastSyncAt = new Date();
      await room.save();

      socket.to(room.roomCode).emit('playback:heartbeat', {
        currentTime: room.currentTime,
        playbackStatus: room.playbackStatus,
        playbackRate: room.playbackRate || 1,
        serverTimestamp: Date.now(),
      });
    });

    socket.on('chat:message', async ({ roomCode, message } = {}) => {
      const room = await validateRoomMembership(roomCode);
      if (!room) return;

      const text = String(message || '').trim();
      if (!text || text.length > 1000) return;

      const saved = await WatchPartyMessage.create({
        roomId: room._id,
        senderId: socket.user.id,
        senderName: socket.user.name,
        senderAvatar: socket.user.avatar,
        message: text,
        messageType: 'chat',
      });

      io.to(room.roomCode).emit('chat:message', {
        _id: saved._id.toString(),
        roomId: room._id.toString(),
        senderId: socket.user.id,
        senderName: socket.user.name,
        senderAvatar: socket.user.avatar,
        message: saved.message,
        messageType: 'chat',
        createdAt: saved.createdAt,
      });
    });

    socket.on('reaction:send', async ({ roomCode, emoji } = {}) => {
      const room = await validateRoomMembership(roomCode);
      if (!room) return;

      const cleanEmoji = String(emoji || '').trim().slice(0, 16);
      if (!cleanEmoji) return;

      const saved = await WatchPartyMessage.create({
        roomId: room._id,
        senderId: socket.user.id,
        senderName: socket.user.name,
        senderAvatar: socket.user.avatar,
        message: cleanEmoji,
        messageType: 'reaction',
      });

      io.to(room.roomCode).emit('reaction:send', {
        _id: saved._id.toString(),
        senderId: socket.user.id,
        senderName: socket.user.name,
        emoji: cleanEmoji,
        createdAt: saved.createdAt,
      });
    });

    socket.on('disconnect', async () => {
      try {
        for (const roomCode of socket.data.rooms) {
          const room = await WatchParty.findOne({ roomCode, isActive: true });
          if (!room) continue;
          const idx = room.participants.findIndex(
            (p) => p.userId.toString() === socket.user.id
          );
          if (idx !== -1) {
            room.participants[idx].isOnline = false;
            await room.save();
            io.to(roomCode).emit('participant:left', {
              userId: socket.user.id,
              name: socket.user.name,
              participants: room.participants,
            });
          }
        }
      } catch {
        // Ignore disconnect cleanup errors during server shutdown
      }
    });
  });

  return io;
}
