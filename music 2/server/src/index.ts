import express, { Request, Response, NextFunction } from 'express';
import compression from 'compression';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { config, validateSecrets, getAllowedOrigins } from './config/env.js';
import { testDbConnection, isUsingMemoryDb, getPool } from './config/db.js';
import { tmdbRateLimiter } from './middleware/rateLimiter.js';
import { authRouter } from './routes/auth.js';
import { tracksRouter } from './routes/tracks.js';
import { likesRouter } from './routes/likes.js';
import { playlistsRouter } from './routes/playlists.js';
import { spotifyRouter } from './routes/spotify.js';
import { historyRouter } from './routes/history.js';
import { libraryRouter } from './routes/library.js';
import { songsRouter } from './routes/songs.js';
import { moviesRouter } from './routes/movies.js';
import { tmdbRouter } from './routes/tmdb.js';
import youtubeRouter from './routes/youtube.js';
import { watchlistRouter } from './routes/watchlist.js';
import { progressRouter } from './routes/progress.js';
import { contentSourcesRouter } from './routes/contentSources.js';
import { userRouter } from './routes/user.js';
import { initTrackRefreshScheduler } from './services/youtubeRefreshService.js';

export const app = express();
app.disable('x-powered-by');
app.use(compression());

// Basic Security Headers via Helmet
app.use(
  helmet({
    contentSecurityPolicy: false, // Vite/HMR and iframe streaming
    crossOriginEmbedderPolicy: false,
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  })
);

// CORS: exact origins, tunnel URL, and any localhost port in development
app.use(
  cors({
    origin: (requestOrigin, callback) => {
      // Allow requests with no origin (e.g. mobile apps, curl, server-to-server)
      if (!requestOrigin) return callback(null, true);

      const allowed = getAllowedOrigins();
      const normalizedOrigin = requestOrigin.trim().replace(/\/+$/, '');

      // Allow if explicitly configured OR if running locally in development on any port OR Cloudflare Quick Tunnels OR LAN IPs
      if (
        allowed.includes(normalizedOrigin) ||
        (config.nodeEnv !== 'production' && (
          /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalizedOrigin) ||
          /^http:\/\/(10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/.test(normalizedOrigin) ||
          /^https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com$/.test(normalizedOrigin)
        ))
      ) {
        return callback(null, true);
      }

      callback(
        new Error(
          `Origin ${requestOrigin} not allowed by CORS (must match an exact origin in ALLOWED_ORIGINS or TUNNEL_URL)`
        )
      );
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'X-Client', 'x-guest-id', 'x-client-id'],
  })
);

// Request size limits & parsers
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// Trust reverse proxies (Cloudflare tunnels, AWS ALB, Nginx) so req.secure and req.ip reflect the client
app.set('trust proxy', true);

// Health check endpoints with memory DB warning
function getHealthPayload() {
  const isMemory = isUsingMemoryDb();
  return {
    status: 'ok',
    app: 'MARQUEE Music API',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    env: config.nodeEnv,
    database: isMemory ? 'memory' : 'mysql',
    ...(isMemory ? { warning: 'memory DB: data is NOT persisted' } : {}),
  };
}

app.get('/health', async (_req: Request, res: Response) => {
  res.json(getHealthPayload());
});

app.get('/api/health', async (_req: Request, res: Response) => {
  res.json(getHealthPayload());
});

const handleDbHealth = async (_req: Request, res: Response) => {
  if (isUsingMemoryDb()) {
    res.json({ status: 'ok', database: 'memory', warning: 'memory DB: data is NOT persisted' });
    return;
  }
  try {
    await getPool().query('SELECT 1 as is_alive');
    res.json({ status: 'ok', database: 'mysql' });
  } catch (err: any) {
    res.status(503).json({ status: 'error', database: 'mysql', error: err?.message || 'Database unreachable' });
  }
};

app.get('/health/db', handleDbHealth);
app.get('/api/health/db', handleDbHealth);

// Mount API routes (supports both /api/path and /path)
const apiRouter = express.Router();
apiRouter.use('/auth', authRouter);
apiRouter.use('/tracks', tracksRouter);
apiRouter.use('/likes', likesRouter);
apiRouter.use('/playlists', playlistsRouter);
apiRouter.use('/spotify', spotifyRouter);
apiRouter.use('/history', historyRouter);
apiRouter.use('/library', libraryRouter);
apiRouter.use('/songs', songsRouter);
apiRouter.use('/movies', moviesRouter);
apiRouter.use('/tmdb', tmdbRateLimiter, tmdbRouter);
apiRouter.use('/youtube', tmdbRateLimiter, youtubeRouter);
apiRouter.use('/watchlist', watchlistRouter);
apiRouter.use('/progress', progressRouter);
apiRouter.use('/content-sources', contentSourcesRouter);
apiRouter.use('/user', userRouter);

// Shortcut routes: /me, /settings, /recent-searches, /lyrics-offset
apiRouter.use('/', authRouter);
apiRouter.use('/', libraryRouter);
apiRouter.use('/', userRouter);

app.use('/api', apiRouter);
app.use('/', apiRouter);

// 404 Handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint not found.' });
});

// Centralized Error Handler
app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[SERVER ERROR]', err);
  const status = err.status || 500;
  res.status(status).json({
    error: err.message || 'Internal server error.',
  });
});

// Start server
if (process.env.NODE_ENV !== 'test') {
  // Enforce strong secrets before opening ports
  validateSecrets();

  app.listen(config.port, '0.0.0.0', async () => {
    console.log(`\n============================================================`);
    console.log(`  MARQUEE Music API Server running on port ${config.port}`);
    console.log(`  Environment: ${config.nodeEnv}`);
    console.log(`  Allowed Origins: ${getAllowedOrigins().join(', ')}`);
    console.log(`============================================================\n`);

    await testDbConnection();
    initTrackRefreshScheduler();
  });
}
