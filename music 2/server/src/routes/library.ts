import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';
import { normalizeVideoId, syncTrackMetadata, TrackSchema } from '../services/trackSyncService.js';

export const libraryRouter = Router();

/**
 * GET /library/bootstrap
 * Single call returning:
 * - recently played (30 distinct tracks)
 * - liked songs (newest first)
 * - playlists with track_count, total_seconds and 4 cover URLs for the preview collage
 * - user settings
 * - lyrics offsets
 */
libraryRouter.get('/bootstrap', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.userId!;

    // 1. Recently played (30 distinct tracks, newest first via v_recently_played view)
    const [recentlyPlayed] = await query<any[]>(
      `SELECT t.video_id, t.title, t.artist, t.album, t.thumbnail_url,
              t.duration_seconds, t.language, t.category, t.is_embeddable,
              r.last_played_at, r.play_count
       FROM v_recently_played r
       JOIN tracks t ON t.video_id = r.video_id
       WHERE r.user_id = ?
       ORDER BY r.last_played_at DESC
       LIMIT 30`,
      [userId]
    );

    // 2. Liked songs, newest first
    const [likedSongs] = await query<any[]>(
      `SELECT t.video_id, t.title, t.artist, t.album, t.thumbnail_url,
              t.duration_seconds, t.language, t.category, t.is_embeddable,
              l.liked_at
       FROM liked_tracks l
       JOIN tracks t ON t.video_id = l.video_id
       WHERE l.user_id = ?
       ORDER BY l.liked_at DESC`,
      [userId]
    );

    // 3. Playlists with counts and 4 preview covers
    const [playlistSummaries] = await query<any[]>(
      `SELECT p.id, p.user_id, p.name, p.description, p.cover_url, p.updated_at, p.created_at,
              COUNT(pt.video_id) AS track_count,
              COALESCE(SUM(t.duration_seconds), 0) AS total_seconds
       FROM playlists p
       LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
       LEFT JOIN tracks t ON t.video_id = pt.video_id
       WHERE p.user_id = ?
       GROUP BY p.id, p.user_id, p.name, p.description, p.cover_url, p.updated_at, p.created_at
       ORDER BY p.updated_at DESC`,
      [userId]
    );

    const enrichedPlaylists = await Promise.all(
      (playlistSummaries || []).map(async (pl: any) => {
        // Fetch up to 4 covers for collage
        const [coverRows] = await query<any[]>(
          `SELECT t.thumbnail_url 
           FROM playlist_tracks pt 
           JOIN tracks t ON t.video_id = pt.video_id
           WHERE pt.playlist_id = ? AND t.thumbnail_url IS NOT NULL 
           ORDER BY pt.position ASC 
           LIMIT 4`,
          [pl.id]
        );

        // Fetch tracks inside playlist so frontend has full song lists available
        const [trackRows] = await query<any[]>(
          `SELECT t.video_id, t.title, t.artist, t.album, t.thumbnail_url,
                  t.duration_seconds, t.language, t.category, t.is_embeddable,
                  pt.position, pt.added_at
           FROM playlist_tracks pt
           JOIN tracks t ON t.video_id = pt.video_id
           WHERE pt.playlist_id = ?
           ORDER BY pt.position ASC`,
          [pl.id]
        );

        const covers = (coverRows || []).map((c: any) => c.thumbnail_url).filter(Boolean);
        const songIds = (trackRows || []).map((t: any) => t.video_id);

        return {
          id: String(pl.id),
          userId: Number(pl.user_id),
          name: pl.name,
          description: pl.description || '',
          coverUrl: pl.cover_url || null,
          trackCount: Number(pl.track_count || 0),
          totalSeconds: Number(pl.total_seconds || 0),
          covers,
          songs: songIds,
          tracks: trackRows || [],
          updatedAt: pl.updated_at,
          createdAt: pl.created_at,
        };
      })
    );

    // 4. User Settings
    const [settingsRows] = await query<any[]>(
      `SELECT music_languages, cover_animation, settings, updated_at
       FROM user_settings
       WHERE user_id = ?
       LIMIT 1`,
      [userId]
    );

    let userSettings = {
      musicLanguages: ['hi', 'en'],
      coverAnimation: 1,
      extraSettings: {},
    };

    if (settingsRows && settingsRows.length > 0) {
      const s = settingsRows[0];
      userSettings = {
        musicLanguages: typeof s.music_languages === 'string' ? JSON.parse(s.music_languages) : s.music_languages || ['hi', 'en'],
        coverAnimation: s.cover_animation !== 0 ? 1 : 0,
        extraSettings: typeof s.settings === 'string' ? JSON.parse(s.settings) : s.settings || {},
      };
    }

    // 5. Lyrics Offsets
    const [offsetsRows] = await query<any[]>(
      `SELECT video_id, offset_ms FROM lyrics_offsets WHERE user_id = ?`,
      [userId]
    );

    const lyricsOffsets: Record<string, number> = {};
    for (const row of offsetsRows || []) {
      lyricsOffsets[row.video_id] = Number(row.offset_ms || 0);
    }

    // Liked video ID list for fast set lookups
    const likedVideoIds = (likedSongs || []).map((s: any) => s.video_id);

    res.json({
      recentlyPlayed: recentlyPlayed || [],
      likedSongs: likedSongs || [],
      likes: likedSongs || [],
      likedVideoIds,
      playlists: enrichedPlaylists,
      settings: userSettings,
      lyricsOffsets,
    });
  } catch (err: any) {
    console.error('[LIBRARY] GET /bootstrap error:', err);
    res.status(500).json({ error: 'Failed to bootstrap user library.' });
  }
});

/**
 * PUT /lyrics-offset/:videoId
 * Updates or creates alignment offset for a song
 */
libraryRouter.put('/lyrics-offset/:videoId', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const cleanVideoId = normalizeVideoId(String(req.params.videoId));
    const offsetMs = parseInt(String(req.body?.offset_ms || req.body?.offsetMs || 0), 10);

    if (!cleanVideoId) {
      res.status(400).json({ error: 'Invalid video ID' });
      return;
    }

    await query(
      `INSERT INTO lyrics_offsets (user_id, video_id, offset_ms, updated_at)
       VALUES (?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE offset_ms = VALUES(offset_ms), updated_at = NOW()`,
      [req.userId, cleanVideoId, offsetMs]
    );

    res.json({ success: true, videoId: cleanVideoId, offsetMs });
  } catch (err: any) {
    console.error('[LIBRARY] PUT lyrics-offset error:', err);
    res.status(500).json({ error: 'Failed to update lyrics offset.' });
  }
});

/**
 * GET /settings
 */
libraryRouter.get('/settings', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const [rows] = await query<any[]>(
      'SELECT music_languages, cover_animation, settings, updated_at FROM user_settings WHERE user_id = ? LIMIT 1',
      [req.userId]
    );

    if (!rows || rows.length === 0) {
      res.json({
        musicLanguages: ['hi', 'en'],
        coverAnimation: 1,
        settings: {},
      });
      return;
    }

    const s = rows[0];
    res.json({
      musicLanguages: typeof s.music_languages === 'string' ? JSON.parse(s.music_languages) : s.music_languages || ['hi', 'en'],
      coverAnimation: s.cover_animation !== 0 ? 1 : 0,
      settings: typeof s.settings === 'string' ? JSON.parse(s.settings) : s.settings || {},
      updatedAt: s.updated_at,
    });
  } catch (err: any) {
    console.error('[LIBRARY] GET /settings error:', err);
    res.status(500).json({ error: 'Failed to fetch settings.' });
  }
});

/**
 * PUT /settings
 */
libraryRouter.put('/settings', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const { musicLanguages, coverAnimation, settings } = req.body;

    const langsVal = musicLanguages ? JSON.stringify(musicLanguages) : null;
    const coverVal = coverAnimation === false || coverAnimation === 0 ? 0 : 1;
    const settingsVal = settings ? JSON.stringify(settings) : null;

    await query(
      `INSERT INTO user_settings (user_id, music_languages, cover_animation, settings, updated_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         music_languages = COALESCE(VALUES(music_languages), user_settings.music_languages),
         cover_animation = VALUES(cover_animation),
         settings = COALESCE(VALUES(settings), user_settings.settings),
         updated_at = NOW()`,
      [req.userId, langsVal, coverVal, settingsVal]
    );

    res.json({ success: true, message: 'Settings saved' });
  } catch (err: any) {
    console.error('[LIBRARY] PUT /settings error:', err);
    res.status(500).json({ error: 'Failed to update settings.' });
  }
});

/**
 * GET /recent-searches
 */
libraryRouter.get('/recent-searches', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const scope = String(req.query.scope || '').trim();
    let sql = 'SELECT id, scope, query, searched_at FROM recent_searches WHERE user_id = ?';
    const params: any[] = [req.userId];

    if (['global', 'movies', 'animation'].includes(scope)) {
      sql += ' AND scope = ?';
      params.push(scope);
    }

    sql += ' ORDER BY searched_at DESC LIMIT 30';

    const [rows] = await query<any[]>(sql, params);
    res.json({ searches: rows || [] });
  } catch (err: any) {
    console.error('[LIBRARY] GET /recent-searches error:', err);
    res.status(500).json({ error: 'Failed to fetch recent searches.' });
  }
});

/**
 * POST /recent-searches
 */
libraryRouter.post('/recent-searches', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const rawScope = String(req.body?.scope || 'global');
    const scope = ['global', 'movies', 'animation'].includes(rawScope) ? rawScope : 'global';
    const searchQueryText = String(req.body?.query || '').trim().slice(0, 200);

    if (!searchQueryText) {
      res.status(400).json({ error: 'Query text cannot be empty' });
      return;
    }

    await query(
      `INSERT INTO recent_searches (user_id, scope, query, searched_at)
       VALUES (?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE searched_at = NOW()`,
      [req.userId, scope, searchQueryText]
    );

    res.json({ success: true, scope, query: searchQueryText });
  } catch (err: any) {
    console.error('[LIBRARY] POST /recent-searches error:', err);
    res.status(500).json({ error: 'Failed to save recent search.' });
  }
});

/**
 * DELETE /recent-searches
 */
libraryRouter.delete('/recent-searches', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const scope = String(req.query.scope || '').trim();
    const id = req.query.id ? Number(req.query.id) : null;

    if (id) {
      await query('DELETE FROM recent_searches WHERE id = ? AND user_id = ?', [id, req.userId]);
    } else if (['global', 'movies', 'animation'].includes(scope)) {
      await query('DELETE FROM recent_searches WHERE user_id = ? AND scope = ?', [req.userId, scope]);
    } else {
      await query('DELETE FROM recent_searches WHERE user_id = ?', [req.userId]);
    }

    res.json({ success: true, message: 'Searches cleared' });
  } catch (err: any) {
    console.error('[LIBRARY] DELETE /recent-searches error:', err);
    res.status(500).json({ error: 'Failed to clear recent searches.' });
  }
});

/**
 * POST /library/merge-guest-data
 * De-duplicated upload of guest data (likes, playlists, history, offsets, searches)
 */
libraryRouter.post('/merge-guest-data', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.userId!;
    const { likes = [], playlists = [], history = [], offsets = {}, searches = [] } = req.body;

    let mergedLikesCount = 0;
    let mergedPlaylistsCount = 0;
    let mergedHistoryCount = 0;

    // 1. Merge Likes
    if (Array.isArray(likes)) {
      for (const item of likes) {
        const videoId = typeof item === 'string' ? item : item?.video_id || item?.id;
        const cleanId = normalizeVideoId(videoId);
        if (!cleanId) continue;

        // Upsert track if object provided
        if (typeof item === 'object') {
          try {
            await syncTrackMetadata({
              video_id: cleanId,
              title: item.title || 'Untitled Track',
              artist: item.artist || 'Unknown Artist',
              thumbnail_url: item.thumbnail_url || item.thumbnail || null,
              duration_seconds: item.duration_seconds || null,
            });
          } catch (e) {}
        } else {
          // Ensure track stub exists
          const [check] = await query<any[]>('SELECT video_id FROM tracks WHERE video_id = ? LIMIT 1', [cleanId]);
          if (!check || check.length === 0) {
            await syncTrackMetadata({
              video_id: cleanId,
              title: 'Synced Track',
              artist: 'MARQUEE Artist',
            });
          }
        }

        const [res] = await query<any>(
          `INSERT INTO liked_tracks (user_id, video_id, liked_at)
           VALUES (?, ?, NOW())
           ON DUPLICATE KEY UPDATE liked_at = liked_at`,
          [userId, cleanId]
        );
        if (res.affectedRows > 0) mergedLikesCount++;
      }
    }

    // 2. Merge Playlists
    if (Array.isArray(playlists)) {
      for (const pl of playlists) {
        if (!pl.name) continue;

        // Create playlist
        const [plResult] = await query<any>(
          `INSERT INTO playlists (user_id, name, description, cover_url, is_public, created_at, updated_at)
           VALUES (?, ?, ?, ?, 0, NOW(), NOW())`,
          [userId, String(pl.name).trim().slice(0, 120), pl.description?.slice(0, 500) || null, pl.coverUrl || pl.cover_url || null]
        );
        const newPlId = plResult.insertId;
        mergedPlaylistsCount++;

        const songs = Array.isArray(pl.songs) ? pl.songs : Array.isArray(pl.tracks) ? pl.tracks : [];
        for (let i = 0; i < songs.length; i++) {
          const songItem = songs[i];
          const rawId = typeof songItem === 'string' ? songItem : songItem?.video_id || songItem?.id;
          const cleanId = normalizeVideoId(rawId);
          if (!cleanId) continue;

          // Ensure track exists
          const [check] = await query<any[]>('SELECT video_id FROM tracks WHERE video_id = ? LIMIT 1', [cleanId]);
          if (!check || check.length === 0) {
            await syncTrackMetadata({
              video_id: cleanId,
              title: typeof songItem === 'object' && songItem?.title ? songItem.title : 'Synced Track',
              artist: typeof songItem === 'object' && songItem?.artist ? songItem.artist : 'MARQUEE Artist',
              thumbnail_url: typeof songItem === 'object' ? songItem.thumbnail_url || songItem.thumbnail : null,
              duration_seconds: typeof songItem === 'object' ? songItem.duration_seconds : null,
            });
          }

          await query(
            `INSERT INTO playlist_tracks (playlist_id, video_id, position, added_at)
             VALUES (?, ?, ?, NOW())
             ON DUPLICATE KEY UPDATE position = position`,
            [newPlId, cleanId, i + 1]
          );
        }
      }
    }

    // 3. Merge History
    if (Array.isArray(history)) {
      for (const h of history) {
        const rawId = h.videoId || h.video_id || h.id;
        const cleanId = normalizeVideoId(rawId);
        if (!cleanId) continue;

        // Ensure track exists
        const [check] = await query<any[]>('SELECT video_id FROM tracks WHERE video_id = ? LIMIT 1', [cleanId]);
        if (!check || check.length === 0) {
          await syncTrackMetadata({
            video_id: cleanId,
            title: h.title || 'Synced Track',
            artist: h.artist || 'MARQUEE Artist',
            thumbnail_url: h.thumbnail_url || h.thumbnail || null,
          });
        }

        await query(
          `INSERT INTO play_history (user_id, video_id, played_at, listened_seconds, completed, skipped, source)
           VALUES (?, ?, NOW(3), ?, ?, ?, ?)`,
          [userId, cleanId, Number(h.listenedSeconds || 30), h.completed ? 1 : 0, h.skipped ? 1 : 0, h.source || 'home']
        );
        mergedHistoryCount++;
      }
    }

    // 4. Merge Offsets
    if (offsets && typeof offsets === 'object') {
      for (const [vId, ms] of Object.entries(offsets)) {
        const cleanId = normalizeVideoId(vId);
        if (!cleanId) continue;
        await query(
          `INSERT INTO lyrics_offsets (user_id, video_id, offset_ms, updated_at)
           VALUES (?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE offset_ms = VALUES(offset_ms), updated_at = NOW()`,
          [userId, cleanId, Number(ms) || 0]
        );
      }
    }

    // 5. Merge Searches
    if (Array.isArray(searches)) {
      for (const s of searches) {
        const q = typeof s === 'string' ? s : s.query;
        if (!q) continue;
        const scope = s.scope || 'global';
        await query(
          `INSERT INTO recent_searches (user_id, scope, query, searched_at)
           VALUES (?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE searched_at = NOW()`,
          [userId, scope, String(q).slice(0, 200)]
        );
      }
    }

    res.json({
      success: true,
      mergedCounts: {
        likes: mergedLikesCount,
        playlists: mergedPlaylistsCount,
        history: mergedHistoryCount,
      },
    });
  } catch (err: any) {
    console.error('[LIBRARY] merge-guest-data error:', err);
    res.status(500).json({ error: 'Failed to merge guest data.' });
  }
});
