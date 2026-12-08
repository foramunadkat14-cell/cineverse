import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { UPLOADS_ROOT } from './middleware/uploadMiddleware.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';
import authRoutes from './routes/authRoutes.js';
import movieRoutes from './routes/movieRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import watchlistRoutes from './routes/watchlistRoutes.js';
import historyRoutes from './routes/historyRoutes.js';
import streamRoutes from './routes/streamRoutes.js';
import roomRoutes from './routes/roomRoutes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  const allowedOrigins = env.clientUrl
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin) || !env.isProd) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
      exposedHeaders: ['Content-Range', 'Accept-Ranges', 'Content-Length'],
    })
  );

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false,
    })
  );

  // Skip gzip compression for binary video streams so byte-range offsets remain exact
  app.use(
    compression({
      filter: (req, res) => {
        if (req.path.startsWith('/api/stream') || req.path.startsWith('/api/hls')) {
          return false;
        }
        return compression.filter(req, res);
      },
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser(env.cookieSecret));

  if (env.nodeEnv !== 'test') {
    app.use(morgan(env.isProd ? 'combined' : 'dev'));
  }

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: env.nodeEnv === 'test' ? 500 : 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many authentication attempts. Please try again later.',
    },
  });

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: env.nodeEnv === 'test' ? 2000 : 300,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api/auth', authLimiter);
  app.use('/api', apiLimiter);

  // Serve uploaded posters, backdrops, and generated demo artwork
  app.use('/uploads', express.static(UPLOADS_ROOT, { maxAge: '7d' }));

  app.get('/api/health', (req, res) => {
    res.json({
      success: true,
      service: 'cineverse-api',
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/movies', movieRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/watchlist', watchlistRoutes);
  app.use('/api/history', historyRoutes);
  app.use('/api', streamRoutes);
  app.use('/api/rooms', roomRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
