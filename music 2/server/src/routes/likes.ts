import { Router, Request, Response } from 'express';
import { query } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizeVideoId, syncTrackMetadata, TrackSchema } from '../services/trackSyncService.js';

export const likesRouter = Router();

/**
 * GET /likes
 * Returns all liked songs for the authenticated user, newest first
 */
likesRouter.get('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const [rows] = await query<any[]>(
      `SELECT t.video_id, t.title, t.artist, t.album, t.thumbnail_url, 
              t.duration_seconds, t.language, t.category, t.is_embeddable, 
              l.liked_at
       FROM liked_tracks l
       JOIN tracks t ON t.video_id = l.video_id
       WHERE l.user_id = ?
       ORDER BY l.liked_at DESC`,
      [req.userId]
    );

    res.json({
      tracks: rows || [],
      videoIds: (rows || []).map((r: any) => r.video_id),
    });
  } catch (err: any) {
    console.error('[LIKES] GET / error:', err);
    res.status(500).json({ error: 'Failed to fetch liked songs.' });
  }
});

/**
 * POST /likes/:videoId
 * Likes a song for the current user. Upserts track metadata first if provided.
 */
likesRouter.post('/:videoId', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const rawVideoId = String(req.params.videoId);
    const cleanVideoId = normalizeVideoId(rawVideoId);

    if (!cleanVideoId) {
      res.status(400).json({ error: 'Invalid video ID.' });
      return;
    }

    // If client supplied track metadata in body, sync track first
    if (req.body?.track) {
      try {
        const parsed = TrackSchema.safeParse({
          ...req.body.track,
          video_id: cleanVideoId,
        });
        if (parsed.success) {
          await syncTrackMetadata(parsed.data);
        }
      } catch (syncErr) {
        console.warn('[LIKES] Metadata sync warning:', syncErr);
      }
    }

    // Verify track exists in tracks table; if not and title/artist provided at root:
    const [trackCheck] = await query<any[]>('SELECT video_id FROM tracks WHERE video_id = ? LIMIT 1', [cleanVideoId]);
    if (!trackCheck || trackCheck.length === 0) {
      const title = req.body?.title || 'Unknown Track';
      const artist = req.body?.artist || 'Unknown Artist';
      const thumb = req.body?.thumbnail_url || req.body?.thumbnail || null;
      const duration = req.body?.duration_seconds || null;

      await syncTrackMetadata({
        video_id: cleanVideoId,
        title,
        artist,
        thumbnail_url: thumb,
        duration_seconds: duration,
      });
    }

    // Parameterized INSERT IGNORE into liked_tracks
    await query(
      `INSERT INTO liked_tracks (user_id, video_id, liked_at)
       VALUES (?, ?, NOW())
       ON DUPLICATE KEY UPDATE liked_at = NOW()`,
      [req.userId, cleanVideoId]
    );

    res.json({ success: true, videoId: cleanVideoId, liked: true });
  } catch (err: any) {
    console.error('[LIKES] POST /:videoId error:', err);
    res.status(500).json({ error: 'Failed to like song.' });
  }
});

/**
 * DELETE /likes/:videoId
 * Unlikes a song for the current user
 */
likesRouter.delete('/:videoId', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const rawVideoId = String(req.params.videoId);
    const cleanVideoId = normalizeVideoId(rawVideoId);

    if (!cleanVideoId) {
      res.status(400).json({ error: 'Invalid video ID.' });
      return;
    }

    await query('DELETE FROM liked_tracks WHERE user_id = ? AND video_id = ?', [req.userId, cleanVideoId]);

    res.json({ success: true, videoId: cleanVideoId, liked: false });
  } catch (err: any) {
    console.error('[LIKES] DELETE /:videoId error:', err);
    res.status(500).json({ error: 'Failed to remove like.' });
  }
});
