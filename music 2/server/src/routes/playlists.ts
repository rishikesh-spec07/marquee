import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizeVideoId, syncTrackMetadata, TrackSchema } from '../services/trackSyncService.js';

export const playlistsRouter = Router();

const CreatePlaylistSchema = z.object({
  name: z.string().min(1, 'Playlist name is required').max(120),
  description: z.string().max(500).optional().nullable(),
  cover_url: z.string().max(500).optional().nullable(),
  is_public: z.boolean().optional(),
});

/**
 * GET /playlists
 * Returns all playlists owned by the authenticated user with counts & 4 cover URLs
 */
playlistsRouter.get('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const [playlists] = await query<any[]>(
      `SELECT p.id, p.user_id, p.name, p.description, p.cover_url, p.updated_at, p.created_at,
              COUNT(pt.video_id) AS track_count,
              COALESCE(SUM(t.duration_seconds), 0) AS total_seconds
       FROM playlists p
       LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
       LEFT JOIN tracks t ON t.video_id = pt.video_id
       WHERE p.user_id = ?
       GROUP BY p.id, p.user_id, p.name, p.description, p.cover_url, p.updated_at, p.created_at
       ORDER BY p.updated_at DESC`,
      [req.userId]
    );

    // Fetch up to 4 cover previews for each playlist
    const enrichedPlaylists = await Promise.all(
      (playlists || []).map(async (pl: any) => {
        const [coverRows] = await query<any[]>(
          `SELECT t.thumbnail_url 
           FROM playlist_tracks pt 
           JOIN tracks t ON t.video_id = pt.video_id
           WHERE pt.playlist_id = ? AND t.thumbnail_url IS NOT NULL 
           ORDER BY pt.position ASC 
           LIMIT 4`,
          [pl.id]
        );
        const covers = (coverRows || []).map((c: any) => c.thumbnail_url).filter(Boolean);
        return {
          id: String(pl.id),
          userId: Number(pl.user_id),
          name: pl.name,
          description: pl.description || '',
          coverUrl: pl.cover_url || null,
          trackCount: Number(pl.track_count || 0),
          totalSeconds: Number(pl.total_seconds || 0),
          covers,
          updatedAt: pl.updated_at,
          createdAt: pl.created_at,
        };
      })
    );

    res.json({ playlists: enrichedPlaylists });
  } catch (err: any) {
    console.error('[PLAYLISTS] GET / error:', err);
    res.status(500).json({ error: 'Failed to fetch playlists.' });
  }
});

/**
 * POST /playlists
 * Creates a new playlist for the user
 */
playlistsRouter.post('/', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const parse = CreatePlaylistSchema.safeParse(req.body);
    if (!parse.success) {
      res.status(400).json({ error: parse.error.issues[0].message });
      return;
    }

    const { name, description, cover_url, is_public } = parse.data;

    const [result] = await query<any>(
      `INSERT INTO playlists (user_id, name, description, cover_url, is_public, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
      [req.userId, name.trim(), description?.trim() || null, cover_url || null, is_public ? 1 : 0]
    );

    const playlistId = String(result.insertId);

    res.status(201).json({
      success: true,
      playlist: {
        id: playlistId,
        userId: req.userId,
        name: name.trim(),
        description: description?.trim() || '',
        coverUrl: cover_url || null,
        trackCount: 0,
        totalSeconds: 0,
        covers: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    });
  } catch (err: any) {
    console.error('[PLAYLISTS] POST / error:', err);
    res.status(500).json({ error: 'Failed to create playlist.' });
  }
});

/**
 * Helper to check playlist ownership
 */
async function checkOwnership(playlistId: number | string, userId: number): Promise<boolean> {
  const [rows] = await query<any[]>('SELECT id FROM playlists WHERE id = ? AND user_id = ? LIMIT 1', [
    playlistId,
    userId,
  ]);
  return Boolean(rows && rows.length > 0);
}

/**
 * GET /playlists/:id
 * Fetches single playlist with full tracks. Enforces ownership (or public).
 */
playlistsRouter.get('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const playlistId = req.params.id;

    const [playlistRows] = await query<any[]>(
      'SELECT id, user_id, name, description, cover_url, is_public, created_at, updated_at FROM playlists WHERE id = ? LIMIT 1',
      [playlistId]
    );

    if (!playlistRows || playlistRows.length === 0) {
      res.status(404).json({ error: 'Playlist not found.' });
      return;
    }

    const pl = playlistRows[0];

    // Ownership check: strictly block unauthorized access
    if (Number(pl.user_id) !== req.userId && !pl.is_public) {
      res.status(403).json({ error: 'You do not have permission to view this playlist.' });
      return;
    }

    const [trackRows] = await query<any[]>(
      `SELECT t.video_id, t.title, t.artist, t.album, t.thumbnail_url,
              t.duration_seconds, t.language, t.category, t.is_embeddable,
              pt.position, pt.added_at
       FROM playlist_tracks pt
       JOIN tracks t ON t.video_id = pt.video_id
       WHERE pt.playlist_id = ?
       ORDER BY pt.position ASC`,
      [playlistId]
    );

    const covers = (trackRows || [])
      .map((r: any) => r.thumbnail_url)
      .filter(Boolean)
      .slice(0, 4);

    const totalSeconds = (trackRows || []).reduce((acc: number, r: any) => acc + (r.duration_seconds || 0), 0);

    res.json({
      playlist: {
        id: String(pl.id),
        userId: Number(pl.user_id),
        name: pl.name,
        description: pl.description || '',
        coverUrl: pl.cover_url,
        trackCount: (trackRows || []).length,
        totalSeconds,
        covers,
        createdAt: pl.created_at,
        updatedAt: pl.updated_at,
        tracks: trackRows || [],
      },
    });
  } catch (err: any) {
    console.error('[PLAYLISTS] GET /:id error:', err);
    res.status(500).json({ error: 'Failed to fetch playlist details.' });
  }
});

/**
 * PATCH /playlists/:id
 * Updates playlist name, description, cover. Checks ownership.
 */
playlistsRouter.patch('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const playlistId = String(req.params.id);
    const isOwner = await checkOwnership(playlistId, req.userId!);
    if (!isOwner) {
      res.status(403).json({ error: 'You do not have permission to modify this playlist.' });
      return;
    }

    const { name, description, cover_url } = req.body;
    const updates: string[] = ['updated_at = NOW()'];
    const values: any[] = [];

    if (name !== undefined) {
      updates.push('name = ?');
      values.push(String(name).trim().slice(0, 120));
    }
    if (description !== undefined) {
      updates.push('description = ?');
      values.push(description ? String(description).trim().slice(0, 500) : null);
    }
    if (cover_url !== undefined) {
      updates.push('cover_url = ?');
      values.push(cover_url ? String(cover_url).trim().slice(0, 500) : null);
    }

    values.push(playlistId, req.userId);
    await query(`UPDATE playlists SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`, values);

    res.json({ success: true, message: 'Playlist updated.' });
  } catch (err: any) {
    console.error('[PLAYLISTS] PATCH /:id error:', err);
    res.status(500).json({ error: 'Failed to update playlist.' });
  }
});

/**
 * DELETE /playlists/:id
 * Deletes playlist. Checks ownership.
 */
playlistsRouter.delete('/:id', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const playlistId = String(req.params.id);
    const isOwner = await checkOwnership(playlistId, req.userId!);
    if (!isOwner) {
      res.status(403).json({ error: 'You do not have permission to delete this playlist.' });
      return;
    }

    await query('DELETE FROM playlists WHERE id = ? AND user_id = ?', [playlistId, req.userId]);
    res.json({ success: true, message: 'Playlist deleted.' });
  } catch (err: any) {
    console.error('[PLAYLISTS] DELETE /:id error:', err);
    res.status(500).json({ error: 'Failed to delete playlist.' });
  }
});

/**
 * POST /playlists/:id/tracks
 * Appends a track to the playlist. Checks ownership and syncs track metadata.
 */
playlistsRouter.post('/:id/tracks', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const playlistId = String(req.params.id);
    const isOwner = await checkOwnership(playlistId, req.userId!);
    if (!isOwner) {
      res.status(403).json({ error: 'You do not have permission to modify this playlist.' });
      return;
    }

    const rawVideoId = req.body?.videoId || req.body?.video_id;
    const cleanVideoId = normalizeVideoId(rawVideoId);

    if (!cleanVideoId) {
      res.status(400).json({ error: 'Missing or invalid video ID.' });
      return;
    }

    // Sync track metadata if supplied
    if (req.body?.track) {
      try {
        const parsed = TrackSchema.safeParse({ ...req.body.track, video_id: cleanVideoId });
        if (parsed.success) await syncTrackMetadata(parsed.data);
      } catch (e) {}
    }

    // Ensure track exists in tracks table
    const [existingTrack] = await query<any[]>('SELECT video_id FROM tracks WHERE video_id = ? LIMIT 1', [cleanVideoId]);
    if (!existingTrack || existingTrack.length === 0) {
      await syncTrackMetadata({
        video_id: cleanVideoId,
        title: req.body?.title || 'Unknown Track',
        artist: req.body?.artist || 'Unknown Artist',
        thumbnail_url: req.body?.thumbnail_url || req.body?.thumbnail || null,
        duration_seconds: req.body?.duration_seconds || null,
      });
    }

    // Find next position
    const [posRows] = await query<any[]>(
      'SELECT COALESCE(MAX(position), 0) AS max_pos FROM playlist_tracks WHERE playlist_id = ?',
      [playlistId]
    );
    const nextPos = (posRows?.[0]?.max_pos || 0) + 1;

    // Insert track
    await query(
      `INSERT INTO playlist_tracks (playlist_id, video_id, position, added_at)
       VALUES (?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE position = position`,
      [playlistId, cleanVideoId, nextPos]
    );

    await query('UPDATE playlists SET updated_at = NOW() WHERE id = ?', [playlistId]);

    res.json({ success: true, message: 'Track added to playlist', videoId: cleanVideoId, position: nextPos });
  } catch (err: any) {
    console.error('[PLAYLISTS] POST /:id/tracks error:', err);
    res.status(500).json({ error: 'Failed to add track to playlist.' });
  }
});

/**
 * DELETE /playlists/:id/tracks/:videoId
 * Removes track from playlist. Checks ownership.
 */
playlistsRouter.delete('/:id/tracks/:videoId', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const playlistId = String(req.params.id);
    const isOwner = await checkOwnership(playlistId, req.userId!);
    if (!isOwner) {
      res.status(403).json({ error: 'You do not have permission to modify this playlist.' });
      return;
    }

    const cleanVideoId = normalizeVideoId(String(req.params.videoId));
    await query('DELETE FROM playlist_tracks WHERE playlist_id = ? AND video_id = ?', [playlistId, cleanVideoId]);
    await query('UPDATE playlists SET updated_at = NOW() WHERE id = ?', [playlistId]);

    res.json({ success: true, message: 'Track removed from playlist' });
  } catch (err: any) {
    console.error('[PLAYLISTS] DELETE track error:', err);
    res.status(500).json({ error: 'Failed to remove track from playlist.' });
  }
});

/**
 * PUT /playlists/:id/order
 * Reorders tracks in one database transaction. Checks ownership.
 */
playlistsRouter.put('/:id/order', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const playlistId = String(req.params.id);
    const isOwner = await checkOwnership(playlistId, req.userId!);
    if (!isOwner) {
      res.status(403).json({ error: 'You do not have permission to reorder this playlist.' });
      return;
    }

    const trackVideoIds = req.body?.trackVideoIds || req.body?.videoIds;
    if (!Array.isArray(trackVideoIds)) {
      res.status(400).json({ error: 'trackVideoIds must be an array of video IDs' });
      return;
    }

    await withTransaction(async (conn) => {
      for (let i = 0; i < trackVideoIds.length; i++) {
        const cleanId = normalizeVideoId(trackVideoIds[i]);
        await conn.query('UPDATE playlist_tracks SET position = ? WHERE playlist_id = ? AND video_id = ?', [
          i + 1,
          playlistId,
          cleanId,
        ]);
      }
      await conn.query('UPDATE playlists SET updated_at = NOW() WHERE id = ?', [playlistId]);
    });

    res.json({ success: true, message: 'Playlist order updated successfully' });
  } catch (err: any) {
    console.error('[PLAYLISTS] PUT /:id/order error:', err);
    res.status(500).json({ error: 'Failed to reorder playlist.' });
  }
});

/**
 * POST /playlists/import-spotify
 * Parses a public Spotify playlist URL via Spotify's public embed page (no API key needed)
 */
playlistsRouter.post('/import-spotify', async (req: Request, res: Response): Promise<void> => {
  try {
    const rawUrl = String(req.body?.url || '').trim();
    const match = rawUrl.match(/(?:open\.spotify\.com\/playlist\/|spotify:playlist:)([a-zA-Z0-9]+)/);
    if (!match) {
      res.status(400).json({ error: 'Please provide a valid Spotify playlist URL (e.g. https://open.spotify.com/playlist/...).' });
      return;
    }

    const playlistId = match[1];
    const embedRes = await fetch(`https://open.spotify.com/embed/playlist/${playlistId}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      },
    });

    if (!embedRes.ok) {
      res.status(404).json({ error: 'Could not load Spotify playlist. Make sure it is public.' });
      return;
    }

    const html = await embedRes.text();
    const nextDataMatch = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
    if (!nextDataMatch) {
      res.status(422).json({ error: 'Unable to parse Spotify playlist metadata.' });
      return;
    }

    const nextData = JSON.parse(nextDataMatch[1]);
    const entity = nextData?.props?.pageProps?.state?.data?.entity;
    if (!entity || !Array.isArray(entity.trackList)) {
      res.status(404).json({ error: 'No tracks found in this Spotify playlist.' });
      return;
    }

    const coverArt = entity.coverArt?.sources?.[0]?.url || '';
    const tracks = entity.trackList.map((t: any) => ({
      title: String(t.title || 'Unknown Track').trim(),
      artist: String(t.subtitle || 'Unknown Artist').replace(/\u00a0/g, ' ').trim(),
      duration: Math.round(Number(t.duration || 0) / 1000),
    }));

    res.json({
      name: String(entity.name || 'Spotify Playlist').trim(),
      coverArt,
      tracks,
    });
  } catch (err: any) {
    console.error('[PLAYLISTS] POST /import-spotify error:', err);
    res.status(500).json({ error: 'Failed to import Spotify playlist.' });
  }
});
