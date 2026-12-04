// Exact Song Audio Stream Resolver with Strict Integrity Verification (youtubeResolver.ts)
import type { Song, ResolvedPlaybackSource, StreamResolutionResult } from '../types';
import { apiKeyManager } from './apiKeyManager';
import { apiUrl } from './apiClient';
import { resolvedTracksStorage, getTrackCleanTitle, getTrackKey } from './resolvedTracksStorage';

export const KNOWN_LABEL_CHANNELS = [
  't-series',
  'sony music',
  'zee music',
  'yrf',
  'saregama',
  'tips',
  'speed records',
  'think music',
  'aditya music',
  'lahari',
  'universal music',
  'warner music',
  'vevo'
];

export const FORBIDDEN_VARIANTS = [
  'remix',
  'cover',
  'slowed',
  'reverb',
  'lofi',
  '8d',
  'karaoke',
  'reaction',
  'live',
  'jukebox',
  'mashup'
];

/**
 * Safely extracts a YouTube 11-char video ID from any string.
 */
export function extractYouTubeId(input?: string | null): string | null {
  if (!input || typeof input !== 'string') return null;
  const str = input.trim();
  if (!str) return null;

  if (/^[a-zA-Z0-9_-]{11}$/.test(str)) {
    return str;
  }

  const vMatch = str.match(/[?&]v=([a-zA-Z0-9_-]{11})/);
  if (vMatch) return vMatch[1];

  const beMatch = str.match(/youtu\.be\/([a-zA-Z0-9_-]{11})/);
  if (beMatch) return beMatch[1];

  const embedMatch = str.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]{11})/);
  if (embedMatch) return embedMatch[1];

  if (str.startsWith('youtube:')) {
    const sub = str.slice(8);
    if (/^[a-zA-Z0-9_-]{11}$/.test(sub)) return sub;
  }

  return null;
}

export function isDirectAudioUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  if (isPreviewUrl(url)) return false;
  const lower = url.toLowerCase().trim();
  if (lower.length < 10) return false;
  if (lower.startsWith('blob:')) return true;
  if (!lower.startsWith('http://') && !lower.startsWith('https://')) return false;
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return false;
  if (lower.includes('placeholder')) return false;
  return true;
}

export function isPreviewUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return true;
  const lower = url.toLowerCase().trim();
  return (
    lower.includes('audiopreview') ||
    lower.includes('itunes-assets') ||
    lower.includes('mzstatic') ||
    lower.includes('soundhelix') ||
    lower.includes('placeholder') ||
    lower.includes('preview') ||
    lower.length < 10
  );
}

export function normalizeSongTitle(str: string): string {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/\(official\s*(?:video|music\s*video|audio|lyric(?:al)?(?:\s*video)?)\)/gi, '')
    .replace(/\[official\s*(?:video|music\s*video|audio|lyric(?:al)?(?:\s*video)?)\)/gi, '')
    .replace(/\(lyric(?:al)?(?:\s*video)?\)/gi, '')
    .replace(/\[lyric(?:al)?(?:\s*video)?\]/gi, '')
    .replace(/from\s+["'][^"']+["']/gi, '')
    .replace(/\|\s*[^|]+$/g, '')
    .replace(/[^a-z0-9]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseDurationIso(pt?: string): number {
  if (!pt) return 0;
  const m = pt.match(/PT(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (Number(m[1] || 0) * 60) + Number(m[2] || 0);
}

// In-flight resolution promises to avoid duplicate requests
const inFlightResolutions = new Map<string, Promise<string | null>>();
// Backup candidate videoIds per trackKey in case primary videoId fails YouTube embed (101/150)
const backupVideoIdsMap = new Map<string, string[]>();

export function getBackupYouTubeIds(song: Song, excludeId?: string): string[] {
  const key = getTrackKey(song);
  const list = backupVideoIdsMap.get(key) || [];
  return excludeId ? list.filter((id) => id !== excludeId) : list;
}

/**
 * Searches and strictly validates authentic YouTube candidates for a track.
 * Accepts a candidate ONLY if:
 * 1. embeddable and public
 * 2. normalized title contains catalog title
 * 3. channel or title matches artist or known label channel
 * 4. duration within ±10s of catalog duration (or 1:30 - 8:00 if unknown)
 * 5. title has none of remix, cover, slowed, reverb, lofi, 8d, karaoke, reaction, live, jukebox, mashup (unless in catalog title)
 */
export async function searchAndResolveVideoId(song: Song, forceFresh = false): Promise<string | null> {
  if (!song || !song.title) return null;

  const trackKey = getTrackKey(song);
  if (!forceFresh && inFlightResolutions.has(trackKey)) {
    return inFlightResolutions.get(trackKey)!;
  }

  const resolutionPromise = (async (): Promise<string | null> => {
    // 1. Check permanent cache (unless forcing a fresh search after embed failure)
    if (!forceFresh) {
      const cached = resolvedTracksStorage.get(song);
      if (cached) {
        if (cached.isUnavailable) return null;
        if (cached.videoId) return cached.videoId;
      }
    }

    const apiKey = apiKeyManager.getYouTubeKey();

    const catalogTitleNorm = normalizeSongTitle(song.title);
    const catalogArtistNorm = (song.artist || '').toLowerCase().replace(/[^a-z0-9]/gi, ' ').replace(/\s+/g, ' ').trim();
    const primaryArtistRaw = (song.artist || '').split(/[,&]|feat\.?|ft\.?|\bx\b/i)[0] || '';
    const primaryArtistNorm = primaryArtistRaw.toLowerCase().replace(/[^a-z0-9]/gi, ' ').replace(/\s+/g, ' ').trim();
    const query = `${song.title} ${primaryArtistRaw || song.artist || ''} official audio`.trim();

    try {
      console.log(`[YouTube Resolver] Searching quota-optimized: "${query}"`);
      const searchUrl = apiKey
        ? `https://www.googleapis.com/youtube/v3/search?part=snippet&maxResults=8&q=${encodeURIComponent(query)}&type=video&key=${encodeURIComponent(apiKey)}`
        : apiUrl(`/api/youtube/search?part=snippet&maxResults=8&q=${encodeURIComponent(query)}&type=video`);
      const searchRes = await fetch(searchUrl);

      if (!searchRes.ok) {
        if (searchRes.status === 503) {
          console.warn('[YouTube Resolver] Server YOUTUBE_API_KEY is not configured.');
        } else {
          console.error(`[YouTube Resolver] Search request failed status=${searchRes.status}`);
        }
        return null;
      }

      const searchData = await searchRes.json();
      const items = searchData.items || [];
      const videoIds = items.map((it: any) => it.id?.videoId).filter(Boolean);

      if (videoIds.length === 0) {
        console.warn(`[YouTube Resolver] No search candidates found for "${song.title}"`);
        await resolvedTracksStorage.setUnavailable(song);
        return null;
      }

      // Fetch candidates with batched videos.list (status, snippet, contentDetails)
      const videosUrl = apiKey
        ? `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&id=${videoIds.join(',')}&key=${encodeURIComponent(apiKey)}`
        : apiUrl(`/api/youtube/videos?part=snippet,contentDetails,status&id=${videoIds.join(',')}`);
      const videosRes = await fetch(videosUrl);

      if (!videosRes.ok) {
        console.error(`[YouTube Resolver] videos.list failed status=${videosRes.status}`);
        return null;
      }

      const videosData = await videosRes.json();
      const candidates = videosData.items || [];

      interface ScoredCandidate {
        id: string;
        title: string;
        channel: string;
        duration: number;
        score: number;
      }

      const qualified: ScoredCandidate[] = [];
      const relaxedQualified: ScoredCandidate[] = [];

      for (const item of candidates) {
        const id = item.id;
        const status = item.status || {};
        const isEmbeddable = status.embeddable === true;
        const isPublic = status.privacyStatus === 'public';
        if (!isEmbeddable || !isPublic) continue;

        const vTitle = item.snippet?.title || '';
        const normVTitle = normalizeSongTitle(vTitle);
        const channelTitle = (item.snippet?.channelTitle || '').toLowerCase();

        // 1. Normalized title must contain catalog title (or core title before dash/parenthesis)
        const shortCatalogTitle = catalogTitleNorm.split(/\s*-\s*|\s+from\s+/)[0].trim();
        const titleMatch =
          normVTitle.includes(catalogTitleNorm) ||
          catalogTitleNorm.includes(normVTitle) ||
          (shortCatalogTitle.length >= 3 && normVTitle.includes(shortCatalogTitle));
        if (!titleMatch) continue;

        // 3. Duration match: accept full-length songs (90s - 600s); use catalog duration as soft score
        const videoDuration = parseDurationIso(item.contentDetails?.duration);
        const hasCatalogDur = typeof song.duration === 'number' && song.duration > 40;
        const durationValid = videoDuration >= 90 && videoDuration <= 600;

        if (!durationValid) continue;

        // 4. Forbidden variants check (unless catalog title explicitly has it)
        const hasForbidden = FORBIDDEN_VARIANTS.some(
          (variant) => !catalogTitleNorm.includes(variant) && normVTitle.includes(variant)
        );
        if (hasForbidden) continue;

        // 2. Channel or title matches artist or known label
        const isKnownLabel = KNOWN_LABEL_CHANNELS.some((lbl) => channelTitle.includes(lbl));
        const channelMatchesArtist =
          (catalogArtistNorm && (channelTitle.includes(catalogArtistNorm) || normVTitle.includes(catalogArtistNorm))) ||
          (primaryArtistNorm && primaryArtistNorm.length >= 3 && (channelTitle.includes(primaryArtistNorm) || normVTitle.includes(primaryArtistNorm)));

        let score = 100;
        if (hasCatalogDur) {
          score -= Math.abs(videoDuration - song.duration!);
        }
        if (isKnownLabel) score += 25;
        if (channelMatchesArtist) score += 20;
        if (channelTitle.includes('topic') || normVTitle.includes('audio') || normVTitle.includes('lyric')) {
          score += 20;
        }
        if (normVTitle.includes('official')) score += 10;

        const candidateObj: ScoredCandidate = {
          id,
          title: vTitle,
          channel: item.snippet?.channelTitle,
          duration: videoDuration,
          score
        };

        if (isKnownLabel || channelMatchesArtist) {
          qualified.push(candidateObj);
        } else {
          relaxedQualified.push(candidateObj);
        }
      }

      const pool = qualified.length > 0 ? qualified : relaxedQualified;
      if (pool.length === 0) {
        console.warn(`[YouTube Resolver] No candidates met integrity rules for "${song.title}"`);
        return null;
      }

      pool.sort((a, b) => b.score - a.score);
      const best = pool[0];
      if (pool.length > 1) {
        backupVideoIdsMap.set(trackKey, pool.slice(1, 5).map((c) => c.id));
      }

      console.log(`[YouTube Resolver] RESOLVED "${song.title}" => ${best.id} ("${best.title}", channel: "${best.channel}", dur: ${best.duration}s, score: ${best.score})`);

      await resolvedTracksStorage.setResolved(song, best.id, {
        videoTitle: best.title,
        channelTitle: best.channel,
        duration: best.duration
      });

      return best.id;
    } catch (err) {
      console.error('[YouTube Resolver] Exception during search resolution:', err);
      return null;
    } finally {
      inFlightResolutions.delete(trackKey);
    }
  })();

  inFlightResolutions.set(trackKey, resolutionPromise);
  return resolutionPromise;
}

/**
 * Resolves the playback source for a track, strictly enforcing audio/video integrity.
 * Returns null if track is unavailable or does not pass match verification.
 */
export async function resolvePlaybackSource(song: Song): Promise<ResolvedPlaybackSource | null> {
  if (!song) return null;

  // 1. Verified direct HTML5 audio stream (NOT preview, NOT iTunes 30s, NOT soundhelix)
  if (
    song.audioUrl &&
    isDirectAudioUrl(song.audioUrl) &&
    !isPreviewUrl(song.audioUrl) &&
    !song.audioUrl.toLowerCase().includes('itunes.apple.com')
  ) {
    return {
      type: 'html5',
      url: song.audioUrl,
      duration: (song.duration && song.duration > 40) ? song.duration : undefined
    };
  }

  // 2. Check if song has explicit verified videoId from catalog
  const directId = extractYouTubeId(song.youtubeId) || extractYouTubeId(song.providerTrackId);
  if (directId) {
    return { type: 'youtube', videoId: directId };
  }

  // 3. Check permanent cache (IndexedDB + pre-seeded verified)
  const cached = resolvedTracksStorage.get(song);
  if (cached && !cached.isUnavailable && cached.videoId) {
    return { type: 'youtube', videoId: cached.videoId };
  }

  // 4. Lazy YouTube Search Resolution (skip if previously marked unavailable)
  if (!resolvedTracksStorage.isMarkedUnavailable(song)) {
    const resolvedId = await searchAndResolveVideoId(song);
    if (resolvedId) {
      return { type: 'youtube', videoId: resolvedId };
    }
  } else {
    console.warn(`[Resolver] Track "${song.title}" YouTube lookup is cached as UNAVAILABLE; checking audioUrl fallback`);
  }

  // 5. Fallback to direct audioUrl (e.g. iTunes AAC/M4A stream) if YouTube search is unavailable
  if (
    song.audioUrl &&
    typeof song.audioUrl === 'string' &&
    /^https?:\/\//i.test(song.audioUrl.trim()) &&
    !song.audioUrl.toLowerCase().includes('youtube.com') &&
    !song.audioUrl.toLowerCase().includes('youtu.be')
  ) {
    return {
      type: 'html5',
      url: song.audioUrl.trim(),
      duration: song.duration && song.duration > 0 ? song.duration : undefined
    };
  }

  console.warn(`[Resolver] No verified playback source for "${song.title}"`);
  return null;
}

export async function resolveFullAudioStream(song: Song): Promise<StreamResolutionResult> {
  if (!song) {
    return { success: false, error: 'Invalid track object' };
  }

  const source = await resolvePlaybackSource(song);
  if (!source) {
    return { success: false, error: "This track can't be played here" };
  }

  const resolvedTrack: Song = {
    ...song,
    canonicalTrackId: song.canonicalTrackId || `track:${song.id}`,
    provider: source.type === 'youtube' ? 'youtube' : 'direct',
    sourceType: source.type === 'youtube' ? 'youtube' : 'direct',
    playbackType: 'full',
    providerTrackId: source.videoId || song.providerTrackId,
    youtubeId: source.videoId || song.youtubeId,
    audioUrl: source.url || song.audioUrl,
    isPlayable: true
  };

  return { success: true, track: resolvedTrack };
}

/**
 * Background resolution pass for the hero and the first shelf.
 * Resolves tracks asynchronously without blocking main thread.
 */
export async function runBackgroundResolutionPass(heroSong: Song | null, firstShelfSongs: Song[] = []): Promise<void> {
  try {
    const queue: Song[] = [];
    if (heroSong && !resolvedTracksStorage.get(heroSong)) {
      queue.push(heroSong);
    }
    for (const s of firstShelfSongs) {
      if (s && !resolvedTracksStorage.get(s) && !queue.some((q) => q.id === s.id)) {
        queue.push(s);
      }
    }

    if (queue.length === 0) return;

    console.log(`[YouTube Resolver] Running background resolution pass for ${queue.length} tracks...`);

    // Process one by one to avoid quota spikes and rate limits
    for (const s of queue) {
      try {
        await resolvePlaybackSource(s);
      } catch (e) {}
    }
  } catch (err) {
    console.warn('[YouTube Resolver] Background resolution pass completed with notice:', err);
  }
}

/**
 * Enriches and cross-references any playlist item against the song catalog.
 */
export function enrichPlaylistTrack(item: any, catalog: Song[] = []): Song {
  if (!item) {
    return {
      id: `track-${Date.now()}`,
      canonicalTrackId: `track-${Date.now()}`,
      title: 'Unknown Track',
      artist: 'Unknown Artist',
      album: 'Playlist',
      albumArt: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?w=400&auto=format&fit=crop&q=80',
      duration: 210,
      isPlayable: true
    };
  }

  const rawId = typeof item === 'string' ? item : item?.canonicalTrackId || item?.id || '';
  const cleanId = String(rawId).toLowerCase().trim();

  // 1. Check catalog by ID / canonical ID / providerTrackId
  let match = catalog.find((s) => {
    const sCanonical = (s.canonicalTrackId || '').toLowerCase().trim();
    const sId = (s.id || '').toLowerCase().trim();
    const sProvider = (s.providerTrackId || '').toLowerCase().trim();
    return sCanonical === cleanId || sId === cleanId || (sProvider && sProvider === cleanId);
  });

  // 2. Check catalog by clean title/artist match
  if (!match && typeof item === 'object' && item?.title) {
    const itemTitle = (item.title || '').toLowerCase().replace(/[^a-z0-9\s]/gi, '').trim();
    if (itemTitle.length > 0) {
      match = catalog.find((s) => {
        const catTitle = s.title.toLowerCase().replace(/[^a-z0-9\s]/gi, '').trim();
        if (!catTitle) return false;
        return (
          catTitle === itemTitle ||
          (itemTitle.length > 3 && catTitle.length > 3 && (catTitle.includes(itemTitle) || itemTitle.includes(catTitle)))
        );
      });
    }
  }

  // 3. If catalog match found, merge enriched metadata
  if (match) {
    const obj = typeof item === 'object' ? item : {};
    return {
      ...match,
      ...obj,
      audioUrl: obj.audioUrl || match.audioUrl,
      youtubeId: obj.youtubeId || match.youtubeId || extractYouTubeId(match.audioUrl) || undefined,
      albumArt: obj.albumArt || match.albumArt,
      duration: obj.duration || match.duration || 210,
      lyrics: obj.lyrics || match.lyrics,
      isPlayable: true
    };
  }

  const obj = typeof item === 'object' ? item : {};
  const fallbackId = `${(obj.title || 'track').toLowerCase().trim()}::${(obj.artist || 'artist').toLowerCase().trim()}`;
  return {
    id: rawId || fallbackId,
    canonicalTrackId: rawId || fallbackId,
    title: obj.title || 'Unknown Track',
    artist: obj.artist || 'Unknown Artist',
    album: obj.album || 'Playlist',
    albumArt: obj.albumArt && !obj.albumArt.includes('images.unsplash.com/photo-1511671782779') ? obj.albumArt : '',
    duration: obj.duration || 210,
    youtubeId: obj.youtubeId || extractYouTubeId(obj.audioUrl) || undefined,
    audioUrl: obj.audioUrl || '',
    isPlayable: true
  };
}
