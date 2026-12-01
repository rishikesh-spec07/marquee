import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { query } from '../config/db.js';

export const watchlistRouter = Router();

// GET /api/watchlist - List all watchlist items for authenticated user
watchlistRouter.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const mediaType = req.query.media_type as string | undefined;

    let sql = `
      SELECT id, tmdb_id, media_type, title, poster_path, backdrop_path, vote_average, release_year, added_at
      FROM watchlist
      WHERE user_id = ?
    `;
    const params: any[] = [userId];

    if (mediaType && (mediaType === 'movie' || mediaType === 'tv' || mediaType === 'animation')) {
      sql += ' AND media_type = ?';
      params.push(mediaType);
    }
    sql += ' ORDER BY added_at DESC';

    const [rows] = await query<any[]>(sql, params);
    res.json({ watchlist: rows || [] });
  } catch (err: any) {
    console.error('[Watchlist GET Error]', err);
    res.status(500).json({ error: 'Failed to retrieve watchlist.' });
  }
});

// POST /api/watchlist - Add item to watchlist
watchlistRouter.post('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const { tmdb_id, media_type, title, poster_path, backdrop_path, vote_average, release_year } = req.body;

    if (!tmdb_id) {
      res.status(400).json({ error: 'Missing tmdb_id.' });
      return;
    }

    const tid = Number(tmdb_id);
    const mType = String(media_type || 'movie');
    const itemTitle = String(title || '');
    const poster = poster_path ? String(poster_path) : null;
    const backdrop = backdrop_path ? String(backdrop_path) : null;
    const rating = Number(vote_average || 0);
    const year = release_year ? String(release_year) : '';

    const sql = `
      INSERT INTO watchlist (user_id, tmdb_id, media_type, title, poster_path, backdrop_path, vote_average, release_year)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        title = VALUES(title),
        poster_path = VALUES(poster_path),
        backdrop_path = VALUES(backdrop_path),
        vote_average = VALUES(vote_average),
        release_year = VALUES(release_year),
        added_at = NOW()
    `;

    await query(sql, [userId, tid, mType, itemTitle, poster, backdrop, rating, year]);
    res.json({ success: true, message: 'Item added to watchlist.' });
  } catch (err: any) {
    console.error('[Watchlist POST Error]', err);
    res.status(500).json({ error: 'Failed to add item to watchlist.' });
  }
});

// DELETE /api/watchlist - Remove item from watchlist
watchlistRouter.delete('/', requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.userId;
    const tmdbId = Number(req.query.tmdb_id || req.body?.tmdb_id);
    const mediaType = String(req.query.media_type || req.body?.media_type || 'movie');

    if (!tmdbId) {
      res.status(400).json({ error: 'Missing tmdb_id parameter.' });
      return;
    }

    const sql = `DELETE FROM watchlist WHERE user_id = ? AND tmdb_id = ? AND media_type = ?`;
    await query(sql, [userId, tmdbId, mediaType]);

    res.json({ success: true, message: 'Item removed from watchlist.' });
  } catch (err: any) {
    console.error('[Watchlist DELETE Error]', err);
    res.status(500).json({ error: 'Failed to remove item from watchlist.' });
  }
});

// POST /api/watchlist/merge - Batch merge guest local items upon login
watchlistRouter.post('/merge', requireAuth, async (req: Request, res: Response) => {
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
      const itemTitle = String(item.title || '');
      const poster = item.poster_path ? String(item.poster_path) : null;
      const backdrop = item.backdrop_path ? String(item.backdrop_path) : null;
      const rating = Number(item.vote_average || 0);
      const year = item.release_year ? String(item.release_year) : '';

      const sql = `
        INSERT INTO watchlist (user_id, tmdb_id, media_type, title, poster_path, backdrop_path, vote_average, release_year)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE
          title = VALUES(title),
          poster_path = VALUES(poster_path),
          backdrop_path = VALUES(backdrop_path),
          vote_average = VALUES(vote_average),
          release_year = VALUES(release_year)
      `;
      await query(sql, [userId, tid, mType, itemTitle, poster, backdrop, rating, year]);
      mergedCount++;
    }

    res.json({ success: true, count: mergedCount });
  } catch (err: any) {
    console.error('[Watchlist MERGE Error]', err);
    res.status(500).json({ error: 'Failed to merge watchlist items.' });
  }
});

