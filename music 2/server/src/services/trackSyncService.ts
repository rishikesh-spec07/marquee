import { z } from 'zod';
import { query } from '../config/db.js';

export const TrackSchema = z
  .object({
    video_id: z.string().optional(),
    videoId: z.string().optional(),
    title: z.string().min(1).max(300),
    artist: z.string().min(1).max(255),
    album: z.string().max(255).optional().nullable(),
    thumbnail_url: z.string().max(500).optional().nullable(),
    thumbnailUrl: z.string().max(500).optional().nullable(),
    thumbnail: z.string().max(500).optional().nullable(),
    duration_seconds: z.number().int().nonnegative().optional().nullable(),
    durationSeconds: z.number().int().nonnegative().optional().nullable(),
    language: z.string().max(20).optional().nullable(),
    category: z.string().max(30).optional().nullable(),
    is_embeddable: z.union([z.boolean(), z.number()]).optional().nullable(),
    isEmbeddable: z.union([z.boolean(), z.number()]).optional().nullable(),
  })
  .transform((data) => ({
    video_id: (data.video_id || data.videoId || '').trim(),
    title: data.title,
    artist: data.artist,
    album: data.album,
    thumbnail_url: data.thumbnail_url || data.thumbnailUrl || data.thumbnail || null,
    duration_seconds: data.duration_seconds ?? data.durationSeconds ?? null,
    language: data.language,
    category: data.category,
    is_embeddable: data.is_embeddable ?? data.isEmbeddable ?? 1,
  }));

export type TrackInput = {
  video_id?: string;
  videoId?: string;
  title?: string;
  artist?: string;
  album?: string | null;
  thumbnail_url?: string | null;
  thumbnailUrl?: string | null;
  thumbnail?: string | null;
  duration_seconds?: number | null;
  durationSeconds?: number | null;
  language?: string | null;
  category?: string | null;
  is_embeddable?: boolean | number | null;
  isEmbeddable?: boolean | number | null;
};

/**
 * Normalizes a video ID (strips 'youtube:' or 'yt:' prefix if provided by client)
 */
export function normalizeVideoId(id?: string): string {
  if (!id) return '';
  return id.replace(/^(youtube:|yt:|itunes:)/i, '').trim();
}

/**
 * Upserts a track row in MySQL tracks table before any foreign-key reference (likes, playlists, history).
 * Uses parameterized INSERT ... ON DUPLICATE KEY UPDATE and refreshes metadata_refreshed_at.
 */
export async function syncTrackMetadata(track: TrackInput): Promise<void> {
  const cleanVideoId = normalizeVideoId(track.video_id || track.videoId);
  if (!cleanVideoId) {
    throw new Error('Invalid video_id for track sync');
  }

  const sql = `
    INSERT INTO tracks (
      video_id, title, artist, album, thumbnail_url,
      duration_seconds, language, category, is_embeddable,
      metadata_refreshed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
    ON DUPLICATE KEY UPDATE
      title = VALUES(title),
      artist = VALUES(artist),
      album = COALESCE(VALUES(album), tracks.album),
      thumbnail_url = COALESCE(VALUES(thumbnail_url), tracks.thumbnail_url),
      duration_seconds = COALESCE(VALUES(duration_seconds), tracks.duration_seconds),
      language = COALESCE(VALUES(language), tracks.language),
      category = COALESCE(VALUES(category), tracks.category),
      is_embeddable = COALESCE(VALUES(is_embeddable), tracks.is_embeddable),
      metadata_refreshed_at = NOW();
  `;

  const title = (track.title || 'Unknown Track').slice(0, 300);
  const artist = (track.artist || 'Unknown Artist').slice(0, 255);
  const album = track.album ? track.album.slice(0, 255) : null;
  const thumb = (track.thumbnail_url || track.thumbnailUrl || track.thumbnail || null);
  const duration = track.duration_seconds ?? track.durationSeconds ?? null;
  const language = track.language ? track.language.slice(0, 20) : null;
  const category = track.category ? track.category.slice(0, 30) : null;
  const isEmbeddableRaw = track.is_embeddable ?? track.isEmbeddable;
  const isEmbeddableVal = isEmbeddableRaw === undefined || isEmbeddableRaw === null ? 1 : isEmbeddableRaw ? 1 : 0;

  await query(sql, [
    cleanVideoId,
    title,
    artist,
    album,
    thumb ? thumb.slice(0, 500) : null,
    duration,
    language,
    category,
    isEmbeddableVal,
  ]);
}

