import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { query } from '../config/db.js';

export const progressRouter = Router();

// GET /api/progress - Retrieve continue watching list or specific item progress
progressRouter.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const { tmdb_id, media_type } = req.query;

    if (tmdb_id) {
      const tid = Number(tmdb_id);
      const mType = String(media_type || 'movie');
      const sql = `
        SELECT tmdb_id, media_type, season, episode, position_seconds, duration_seconds, title, poster_path, updated_at
        FROM watch_progress
        WHERE user_id = ? AND tmdb_id = ? AND media_type = ?
        LIMIT 1
      `;
      const [rows] = await query<any[]>(sql, [userId, tid, mType]);
      res.json({ progress: rows?.[0] || null });
      return;
    }

    // List all continue watching items
    const mediaTypeFilter = req.query.filter_type as string | undefined;
    let sql = `
      SELECT tmdb_id, media_type, season, episode, position_seconds, duration_seconds, title, poster_path, updated_at
      FROM watch_progress
      WHERE user_id = ?
    `;
    const params: any[] = [userId];

    if (mediaTypeFilter && (mediaTypeFilter === 'movie' || mediaTypeFilter === 'tv' || mediaTypeFilter === 'animation')) {
      sql += ' AND media_type = ?';
      params.push(mediaTypeFilter);
    }

    sql += ' ORDER BY updated_at DESC LIMIT 30';

    const [rows] = await query<any[]>(sql, params);
    res.json({ items: rows || [] });
  } catch (err: any) {
    console.error('[Progress GET Error]', err);
    res.status(500).json({ error: 'Failed to retrieve watch progress.' });
  }
});

// PUT /api/progress - Record playback progress position
progressRouter.put('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const { tmdb_id, media_type, season, episode, position_seconds, duration_seconds, title, poster_path } = req.body;

    if (!tmdb_id) {
      res.status(400).json({ error: 'Missing tmdb_id.' });
      return;
    }

    const tid = Number(tmdb_id);
    const mType = String(media_type || 'movie');
    const s = season !== undefined && season !== null ? Number(season) : null;
    const ep = episode !== undefined && episode !== null ? Number(episode) : null;
    const pos = Math.max(0, Math.round(Number(position_seconds || 0)));
    const dur = Math.max(0, Math.round(Number(duration_seconds || 0)));
    const itemTitle = String(title || '');
    const poster = poster_path ? String(poster_path) : null;

    const sql = `
      INSERT INTO watch_progress (user_id, tmdb_id, media_type, season, episode, position_seconds, duration_seconds, title, poster_path)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        position_seconds = VALUES(position_seconds),
        duration_seconds = VALUES(duration_seconds),
        title = IF(VALUES(title) != '', VALUES(title), title),
        poster_path = IF(VALUES(poster_path) IS NOT NULL, VALUES(poster_path), poster_path),
        updated_at = NOW()
    `;

    await query(sql, [userId, tid, mType, s, ep, pos, dur, itemTitle, poster]);
    res.json({ success: true, position_seconds: pos });
  } catch (err: any) {
    console.error('[Progress PUT Error]', err);
    res.status(500).json({ error: 'Failed to record watch progress.' });
  }
});

// DELETE /api/progress - Remove title from continue watching
progressRouter.delete('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const tmdbId = Number(req.query.tmdb_id || req.body?.tmdb_id);
    const mediaType = String(req.query.media_type || req.body?.media_type || 'movie');

    if (!tmdbId) {
      res.status(400).json({ error: 'Missing tmdb_id.' });
      return;
    }

    const sql = `DELETE FROM watch_progress WHERE user_id = ? AND tmdb_id = ? AND media_type = ?`;
    await query(sql, [userId, tmdbId, mediaType]);

    res.json({ success: true, message: 'Watch progress cleared.' });
  } catch (err: any) {
    console.error('[Progress DELETE Error]', err);
    res.status(500).json({ error: 'Failed to clear watch progress.' });
  }
});

// POST /api/progress/merge - Batch merge guest progress upon login
progressRouter.post('/merge', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const { items } = req.body;

    if (!Array.isArray(items) || items.length === 0) {
      res.json({ success: true, count: 0 });
      return;
    }

    let mergedCount = 0;
    for (const item of items) {
      if (!item.tmdb_id) continue;
      const tid = Number(item.tmdb_id);
      const mType = String(item.media_type || 'movie');
      const s = item.season !== undefined && item.season !== null ? Number(item.season) : null;
      const ep = item.episode !== undefined && item.episode !== null ? Number(item.episode) : null;
      const pos = Number(item.position_seconds || 0);
      const dur = Number(item.duration_seconds || 0);
      const itemTitle = String(item.title || '');
      const poster = item.poster_path ? String(item.poster_path) : null;

      const sql = `
        INSERT INTO watch_progress (user_id, tmdb_id, media_type, season, episode, position_seconds, duration_seconds, title, poster_path)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          position_seconds = GREATEST(position_seconds, VALUES(position_seconds)),
          duration_seconds = VALUES(duration_seconds),
          title = IF(VALUES(title) != '', VALUES(title), title),
          poster_path = IF(VALUES(poster_path) IS NOT NULL, VALUES(poster_path), poster_path),
          updated_at = NOW()
      `;
      await query(sql, [userId, tid, mType, s, ep, pos, dur, itemTitle, poster]);
      mergedCount++;
    }

    res.json({ success: true, count: mergedCount });
  } catch (err: any) {
    console.error('[Progress MERGE Error]', err);
    res.status(500).json({ error: 'Failed to merge watch progress.' });
  }
});

