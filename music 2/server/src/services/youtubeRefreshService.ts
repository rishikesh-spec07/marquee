import { query } from '../config/db.js';
import { config } from '../config/env.js';

/**
 * Parses an ISO 8601 duration (e.g. PT3M45S) into total seconds
 */
export function parseIsoDuration(duration: string): number {
  if (!duration) return 0;
  const match = duration.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) return 0;
  const hours = parseInt(match[1] || '0', 10);
  const minutes = parseInt(match[2] || '0', 10);
  const seconds = parseInt(match[3] || '0', 10);
  return hours * 3600 + minutes * 60 + seconds;
}

/**
 * Refreshes stale track metadata (older than 7 days) via YouTube API in batches of 50
 */
export async function refreshStaleTracks(batchLimit = 100): Promise<{
  scanned: number;
  updated: number;
  markedUnavailable: number;
  skippedDueToNoApiKey?: boolean;
}> {
  if (!config.youtubeApiKey) {
    return { scanned: 0, updated: 0, markedUnavailable: 0, skippedDueToNoApiKey: true };
  }

  // 1. Fetch tracks needing refresh (oldest refreshed first, or never refreshed)
  const [rows] = await query<any[]>(
    `SELECT video_id FROM tracks 
     WHERE metadata_refreshed_at < DATE_SUB(NOW(), INTERVAL 7 DAY) 
     ORDER BY metadata_refreshed_at ASC 
     LIMIT ?`,
    [batchLimit]
  );

  if (!rows || rows.length === 0) {
    return { scanned: 0, updated: 0, markedUnavailable: 0 };
  }

  const allVideoIds: string[] = rows.map((r: any) => r.video_id);
  let updatedCount = 0;
  let unavailableCount = 0;

  // 2. Batch into slices of 50 (YouTube Data API limit per call)
  for (let i = 0; i < allVideoIds.length; i += 50) {
    const batch = allVideoIds.slice(i, i + 50);
    const idParam = batch.join(',');

    try {
      const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&id=${encodeURIComponent(
        idParam
      )}&key=${config.youtubeApiKey}`;

      const res = await fetch(url);
      if (!res.ok) {
        console.warn('[YT Refresh] YouTube API returned status', res.status);
        break;
      }

      const data = (await res.json()) as any;
      const returnedItems: any[] = data.items || [];
      const foundIds = new Set<string>();

      for (const item of returnedItems) {
        foundIds.add(item.id);
        const snippet = item.snippet || {};
        const contentDetails = item.contentDetails || {};
        const status = item.status || {};

        const isEmbeddable = status.embeddable !== false;
        const durationSec = parseIsoDuration(contentDetails.duration);
        const title = snippet.title || 'Untitled Track';
        const artist = snippet.channelTitle || 'Unknown Artist';
        const thumb = snippet.thumbnails?.high?.url || snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url || null;

        if (!isEmbeddable) {
          unavailableCount++;
          await query(
            `UPDATE tracks 
             SET is_embeddable = 0, unavailable_at = NOW(), metadata_refreshed_at = NOW() 
             WHERE video_id = ?`,
            [item.id]
          );
        } else {
          updatedCount++;
          await query(
            `UPDATE tracks 
             SET title = ?, artist = ?, thumbnail_url = COALESCE(?, thumbnail_url), 
                 duration_seconds = COALESCE(?, duration_seconds), is_embeddable = 1,
                 metadata_refreshed_at = NOW() 
             WHERE video_id = ?`,
            [title.slice(0, 300), artist.slice(0, 255), thumb, durationSec || null, item.id]
          );
        }
      }

      // Check if any video was not returned (deleted, banned, or private)
      for (const reqId of batch) {
        if (!foundIds.has(reqId)) {
          unavailableCount++;
          await query(
            `UPDATE tracks 
             SET unavailable_at = NOW(), is_embeddable = 0, metadata_refreshed_at = NOW() 
             WHERE video_id = ?`,
            [reqId]
          );
        }
      }
    } catch (e: any) {
      console.error('[YT Refresh] Batch error:', e.message);
    }
  }

  return {
    scanned: allVideoIds.length,
    updated: updatedCount,
    markedUnavailable: unavailableCount,
  };
}

/**
 * Initializes a 24-hour background scheduler for metadata refresh
 */
export function initTrackRefreshScheduler(): void {
  // Run once on startup after 30s delay
  setTimeout(() => {
    refreshStaleTracks(50).catch((e) => console.warn('[YT Refresh] Startup check:', e.message));
  }, 30000).unref();

  // Run every 24 hours
  setInterval(() => {
    refreshStaleTracks(100).catch((e) => console.warn('[YT Refresh] Interval check:', e.message));
  }, 24 * 60 * 60 * 1000).unref();
}
