import type { Song, LyricLine } from '../types';

export interface TrackLyrics {
  canonicalTrackId: string;
  type: 'synced' | 'plain';
  lines: LyricLine[];
}

export interface ParsedLyrics {
  type: 'synced' | 'plain';
  lines: LyricLine[];
}

export function sanitizeMusicMetadata(rawTitle: string, rawArtist: string): { title: string; artist: string } {
  let title = rawTitle || '';
  let artist = rawArtist || '';

  if (title.includes(' - ')) {
    const parts = title.split(' - ');
    if (!artist || artist === 'Artist' || artist.includes('Topic') || artist.includes('VEVO')) {
      artist = parts[0].trim();
    }
    title = parts.slice(1).join(' - ').trim();
  }

  title = title
    .replace(/\(official\s*(video|audio|music video|lyric video|lyrics)?\)/gi, '')
    .replace(/\[official\s*(video|audio|music video|lyric video|lyrics)?\]/gi, '')
    .replace(/\(lyric\s*video\)/gi, '')
    .replace(/\(lyrics\)/gi, '')
    .replace(/\[lyrics\]/gi, '')
    .replace(/\(audio\)/gi, '')
    .replace(/\[audio\]/gi, '')
    .replace(/\|.*/g, '')
    .replace(/\(ft\..*\)/gi, '')
    .replace(/\[ft\..*\]/gi, '')
    .replace(/\(feat\..*\)/gi, '')
    .replace(/\[feat\..*\]/gi, '')
    .trim();

  artist = artist
    .replace(/- Topic$/gi, '')
    .replace(/VEVO$/gi, '')
    .replace(/ft\..*/gi, '')
    .replace(/feat\..*/gi, '')
    .trim();

  return { title: title || rawTitle, artist: artist || rawArtist };
}

/**
 * Universal, Specification-Compliant LRC Parser.
 * Handles:
 * - mm:ss, mm:ss.xx, mm:ss.xxx (e.g. [01:23.45] -> 83.45 seconds)
 * - Multiple timestamps on one line: [00:10.00][00:15.00]Same lyric -> multiple timed entries
 * - Strips metadata lines: [ar:], [ti:], [al:], [by:], [re:], [offset:], [length:], etc.
 * - Preserves plain lyrics without faking timestamps
 * - Preserves any unparsed text lines so no lyric lines are silently discarded
 */
export function parseLrcLyrics(lrcText: string): ParsedLyrics {
  if (!lrcText || typeof lrcText !== 'string') {
    return { type: 'plain', lines: [] };
  }

  const rawLines = lrcText.split(/\r?\n/);
  const timedLines: LyricLine[] = [];
  const untimedLines: string[] = [];

  // Match timestamp brackets: [mm:ss], [mm:ss.xx], [mm:ss.xxx], [m:ss.xx]
  const timestampRegex = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  // Metadata tags: [ar:...], [ti:...], [al:...], [by:...], [re:...], [offset:...], [length:...], etc.
  const metadataRegex = /^\s*\[(ar|ti|al|by|re|offset|length|tool|ve|hash|encoded_by):.*\]\s*$/i;

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) continue;

    // Ignore metadata lines
    if (metadataRegex.test(line)) {
      continue;
    }

    // Check for timestamps on this line
    const matches = Array.from(line.matchAll(timestampRegex));

    if (matches.length > 0) {
      // Strip timestamps to extract lyric text
      const text = line.replace(timestampRegex, '').trim();

      for (const m of matches) {
        const mins = parseInt(m[1], 10);
        const secs = parseInt(m[2], 10);
        let fraction = 0;
        if (m[3]) {
          // Parse fraction accurately: "45" -> 0.45, "500" -> 0.5, "05" -> 0.05
          fraction = parseFloat(`0.${m[3]}`);
          if (isNaN(fraction)) fraction = 0;
        }

        const totalSeconds = Number((mins * 60 + secs + fraction).toFixed(3));
        timedLines.push({
          time: totalSeconds,
          text: text || '♪' // preserve line even if instrumental interval
        });
      }
    } else {
      // Text line without timestamp
      const clean = line.replace(/^\[[^\]]*\]$/, '').trim();
      if (clean.length > 0) {
        untimedLines.push(clean);
      }
    }
  }

  // If timed entries exist, treat as synced lyrics
  if (timedLines.length > 0) {
    timedLines.sort((a, b) => a.time - b.time);

    // If there were any untimed lines alongside timed lines, preserve them at the end
    if (untimedLines.length > 0) {
      const lastTime = timedLines[timedLines.length - 1].time;
      untimedLines.forEach((text, i) => {
        timedLines.push({
          time: Number((lastTime + (i + 1) * 2.5).toFixed(3)),
          text
        });
      });
    }

    return {
      type: 'synced',
      lines: timedLines
    };
  }

  // Otherwise, treat as plain lyrics
  if (untimedLines.length > 0) {
    return {
      type: 'plain',
      lines: untimedLines.map((text, idx) => ({
        time: idx,
        text
      }))
    };
  }

  return { type: 'plain', lines: [] };
}

// Request ID and cancellation tokens to prevent stale async responses
let activeLyricsRequestId = 0;
let activeAbortController: AbortController | null = null;

export function cancelLyricsFetch() {
  activeLyricsRequestId++;
  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }
}

/**
 * Fetch LRCLIB synced or plain lyrics for a canonical track object.
 * Strictly guarantees:
 * - Race-condition prevention via incrementing requestId and AbortController
 * - No fake or hallucinated procedural filler lyrics
 * - Returns null when legitimate sources fail so UI displays authentic empty state
 */
export async function fetchLyricsForTrack(track: Song): Promise<TrackLyrics | null> {
  if (!track || !track.title) return null;

  // Increment request ID so any older pending requests are discarded
  const requestId = ++activeLyricsRequestId;

  if (activeAbortController) {
    activeAbortController.abort();
    activeAbortController = null;
  }

  const controller = new AbortController();
  activeAbortController = controller;

  const canonicalId = track.canonicalTrackId || track.id;

  // 1. Embedded track lyrics check
  if (track.lyrics) {
    if (Array.isArray(track.lyrics) && track.lyrics.length > 0) {
      return { canonicalTrackId: canonicalId, type: 'synced', lines: track.lyrics };
    }
    if (
      typeof track.lyrics === 'object' &&
      !Array.isArray(track.lyrics) &&
      Array.isArray(track.lyrics.lines) &&
      track.lyrics.lines.length > 0
    ) {
      return {
        canonicalTrackId: canonicalId,
        type: track.lyrics.type || 'synced',
        lines: track.lyrics.lines
      };
    }
  }

  const { title: cleanTitle, artist: cleanArtist } = sanitizeMusicMetadata(track.title, track.artist);

  // 2. Query LRCLIB Get API
  try {
    const url = `https://lrclib.net/api/get?artist_name=${encodeURIComponent(cleanArtist)}&track_name=${encodeURIComponent(cleanTitle)}`;
    const res = await fetch(url, { signal: controller.signal });

    if (requestId !== activeLyricsRequestId) return null;

    if (res.ok) {
      const data = await res.json();
      if (requestId !== activeLyricsRequestId) return null;

      if (data.syncedLyrics) {
        const parsed = parseLrcLyrics(data.syncedLyrics);
        if (parsed.lines.length > 0) {
          return { canonicalTrackId: canonicalId, type: parsed.type, lines: parsed.lines };
        }
      }

      if (data.plainLyrics) {
        const parsed = parseLrcLyrics(data.plainLyrics);
        if (parsed.lines.length > 0) {
          return { canonicalTrackId: canonicalId, type: 'plain', lines: parsed.lines };
        }
      }
    }
  } catch (err: any) {
    if (err?.name !== 'AbortError') {
      console.warn(`[Lyrics Service] Notice fetching lyrics via Get API for "${track.title}":`, err);
    }
  }

  if (requestId !== activeLyricsRequestId) return null;

  // 3. Query LRCLIB Search API fallback (with title + artist, and fallback to title)
  const searchQueries = [
    cleanTitle + ' ' + cleanArtist,
    cleanTitle
  ];

  for (const query of searchQueries) {
    if (requestId !== activeLyricsRequestId) return null;
    try {
      const searchUrl = `https://lrclib.net/api/search?q=${encodeURIComponent(query.trim())}`;
      const searchRes = await fetch(searchUrl, {
        signal: controller.signal,
        headers: { 'User-Agent': 'VisionOS-Music/1.0 (https://visionos.music)' }
      });

      if (requestId !== activeLyricsRequestId) return null;

      if (searchRes.ok) {
        const list = await searchRes.json();
        if (requestId !== activeLyricsRequestId) return null;

        if (Array.isArray(list) && list.length > 0) {
          const match = list.find((item: any) => item.syncedLyrics) || list[0];
          if (match?.syncedLyrics) {
            const parsed = parseLrcLyrics(match.syncedLyrics);
            if (parsed.lines.length > 0) {
              return { canonicalTrackId: canonicalId, type: parsed.type, lines: parsed.lines };
            }
          } else if (match?.plainLyrics) {
            const parsed = parseLrcLyrics(match.plainLyrics);
            if (parsed.lines.length > 0) {
              return { canonicalTrackId: canonicalId, type: 'plain', lines: parsed.lines };
            }
          }
        }
      }
    } catch (searchErr: any) {
      if (searchErr?.name !== 'AbortError') {
        console.warn(`[Lyrics Service] Notice searching lyrics with "${query}":`, searchErr);
      }
    }
  }

  if (requestId !== activeLyricsRequestId) return null;

  // 4. Authentic empty state
  return null;
}
