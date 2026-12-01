import { Router, Request, Response } from 'express';
import { syncTrackMetadata, TrackSchema } from '../services/trackSyncService.js';
import { refreshStaleTracks } from '../services/youtubeRefreshService.js';

export const tracksRouter = Router();

/**
 * POST /tracks/sync
 * Upserts track metadata (video_id, title, artist, thumbnail, duration, language, category)
 * Uses INSERT ... ON DUPLICATE KEY UPDATE and updates metadata_refreshed_at.
 */
tracksRouter.post('/sync', async (req: Request, res: Response): Promise<void> => {
  try {
    const parse = TrackSchema.safeParse(req.body);
    if (!parse.success) {
      res.status(400).json({ error: parse.error.issues[0].message });
      return;
    }

    await syncTrackMetadata(parse.data);
    res.json({ success: true, message: 'Track metadata synchronized' });
  } catch (err: any) {
    console.error('[TRACKS] sync error:', err);
    res.status(500).json({ error: 'Failed to sync track metadata.' });
  }
});

/**
 * POST /tracks/refresh-stale
 * On-demand batch refresh of stale track metadata through the YouTube API (videos.list, batched by 50)
 */
tracksRouter.post('/refresh-stale', async (req: Request, res: Response): Promise<void> => {
  try {
    const limit = Number(req.body?.limit) || 50;
    const result = await refreshStaleTracks(limit);
    res.json({ success: true, result });
  } catch (err: any) {
    console.error('[TRACKS] refresh-stale error:', err);
    res.status(500).json({ error: 'Failed to refresh stale tracks.' });
  }
});
