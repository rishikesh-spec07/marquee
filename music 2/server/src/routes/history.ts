import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizeVideoId, syncTrackMetadata, TrackSchema } from '../services/trackSyncService.js';

export const historyRouter = Router();

const HistorySchema = z.object({
  videoId: z.string().min(1),
  listenedSeconds: z.number().int().nonnegative().optional().default(0),
  completed: z.union([z.boolean(), z.number()]).optional().default(false),
  skipped: z.union([z.boolean(), z.number()]).optional().default(false),
  source: z.enum(['home', 'search', 'playlist', 'liked', 'radio', 'queue', 'other']).optional().default('other'),
  track: TrackSchema.optional(),
  title: z.string().optional(),
  artist: z.string().optional(),
  thumbnail_url: z.string().optional(),
  duration_seconds: z.number().optional(),
});

/**
 * POST /history
 * Records a play event in play_history when a track has played 30s or finished, or when skipped.
 */
historyRouter.post('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const parse = HistorySchema.safeParse(req.body);
    if (!parse.success) {
      res.status(400).json({ error: parse.error.issues[0].message });
      return;
    }

    const { videoId, listenedSeconds, completed, skipped, source, track, title, artist, thumbnail_url, duration_seconds } =
      parse.data;
    const cleanVideoId = normalizeVideoId(videoId);

    const isCompleted = completed ? 1 : 0;
    const isSkipped = skipped ? 1 : 0;

    // Requirement: Record a play in play_history when a track has played 30 seconds or finished (not on every tap), and send skip events as skipped=1.
    if (!isCompleted && !isSkipped && listenedSeconds < 30) {
      res.json({ recorded: false, reason: 'Track played under 30s and was not completed or skipped.' });
      return;
    }

    // Sync track metadata first to prevent foreign key errors
    if (track) {
      try {
        await syncTrackMetadata({ ...track, video_id: cleanVideoId });
      } catch (e) {}
    } else {
      const [existing] = await query<any[]>('SELECT video_id FROM tracks WHERE video_id = ? LIMIT 1', [cleanVideoId]);
      if (!existing || existing.length === 0) {
        await syncTrackMetadata({
          video_id: cleanVideoId,
          title: title || 'Unknown Track',
          artist: artist || 'Unknown Artist',
          thumbnail_url: thumbnail_url || null,
          duration_seconds: duration_seconds || null,
        });
      }
    }

    const [result] = await query<any>(
      `INSERT INTO play_history (user_id, video_id, played_at, listened_seconds, completed, skipped, source)
       VALUES (?, ?, NOW(3), ?, ?, ?, ?)`,
      [req.userId, cleanVideoId, listenedSeconds, isCompleted, isSkipped, source]
    );

    res.status(201).json({
      success: true,
      id: result.insertId,
      videoId: cleanVideoId,
      recorded: true,
    });
  } catch (err: any) {
    console.error('[HISTORY] POST / error:', err);
    res.status(500).json({ error: 'Failed to record play history.' });
  }
});

/**
 * GET /history
 * Returns user's play history
 */
historyRouter.get('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const [rows] = await query<any[]>(
      `SELECT h.id, h.video_id, h.played_at, h.listened_seconds, h.completed, h.skipped, h.source,
              t.title, t.artist, t.album, t.thumbnail_url, t.duration_seconds
       FROM play_history h
       JOIN tracks t ON t.video_id = h.video_id
       WHERE h.user_id = ?
       ORDER BY h.played_at DESC
       LIMIT ?`,
      [req.userId, limit]
    );

    res.json({ history: rows || [] });
  } catch (err: any) {
    console.error('[HISTORY] GET / error:', err);
    res.status(500).json({ error: 'Failed to fetch play history.' });
  }
});
