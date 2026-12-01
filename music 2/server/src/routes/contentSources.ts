import { Router, Request, Response } from 'express';
import { query } from '../config/db.js';

export const contentSourcesRouter = Router();

// GET /api/content-sources/:mediaType/:tmdbId
contentSourcesRouter.get('/:mediaType/:tmdbId', async (req: Request, res: Response) => {
  try {
    const { mediaType, tmdbId } = req.params;
    const tid = Number(tmdbId);
    const mType = String(mediaType || 'movie');

    const sql = `
      SELECT id, tmdb_id, media_type, kind, source_ref, quality, language, license_note, verified_at
      FROM content_sources
      WHERE tmdb_id = ? AND media_type = ?
      ORDER BY FIELD(kind, 'licensed_file', 'internet_archive', 'youtube') ASC
    `;

    const [rows] = await query<any[]>(sql, [tid, mType]);
    res.json({ sources: rows || [] });
  } catch (err: any) {
    console.error('[ContentSources GET Error]', err);
    res.status(500).json({ error: 'Failed to retrieve content sources.' });
  }
});

// GET /api/content-sources (fallback with query params)
contentSourcesRouter.get('/', async (req: Request, res: Response) => {
  try {
    const tmdbId = Number(req.query.tmdb_id);
    const mediaType = String(req.query.media_type || 'movie');

    if (!tmdbId) {
      res.status(400).json({ error: 'Missing tmdb_id.' });
      return;
    }

    const sql = `
      SELECT id, tmdb_id, media_type, kind, source_ref, quality, language, license_note, verified_at
      FROM content_sources
      WHERE tmdb_id = ? AND media_type = ?
      ORDER BY FIELD(kind, 'licensed_file', 'internet_archive', 'youtube') ASC
    `;

    const [rows] = await query<any[]>(sql, [tmdbId, mediaType]);
    res.json({ sources: rows || [] });
  } catch (err: any) {
    console.error('[ContentSources GET Error]', err);
    res.status(500).json({ error: 'Failed to retrieve content sources.' });
  }
});

