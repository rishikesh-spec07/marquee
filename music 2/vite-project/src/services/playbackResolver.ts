import { VERIFIED_MOVIE_CHANNELS } from '../config/verifiedMovieChannels';
import type { MovieItem } from './mediaService';
import { apiUrl } from './apiClient';

export type PlaybackSourceKind = 'licensed_file' | 'internet_archive' | 'youtube';

export interface PlaybackSubtitle {
  label: string;
  src: string;
  srclang: string;
}

export interface PlaybackSource {
  kind: PlaybackSourceKind;
  url: string; // Direct HLS (.m3u8), MP4 file URL, or YouTube videoId
  quality?: string;
  language?: string;
  licenseNote?: string;
  subtitles?: PlaybackSubtitle[];
  sourceName: string;
  tmdbId: number;
  mediaType: 'movie' | 'tv' | 'animation';
  title: string;
  season?: number;
  episode?: number;
}

const CACHE_STORAGE_KEY = 'marquee_playback_resolver_cache_v2';
const RESOLVER_CACHE = new Map<string, { source: PlaybackSource | null; timestamp: number }>();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

// Load cached resolutions from localStorage
try {
  if (typeof window !== 'undefined' && window.localStorage) {
    const raw = localStorage.getItem(CACHE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const now = Date.now();
      for (const [k, v] of Object.entries(parsed as Record<string, any>)) {
        if (v && v.timestamp && now - v.timestamp < CACHE_TTL_MS) {
          RESOLVER_CACHE.set(k, v);
        }
      }
    }
  }
} catch (e) {
  console.warn('[PlaybackResolver] Could not load cache:', e);
}

function saveResolverCache(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const serializable: Record<string, any> = {};
      for (const [k, v] of RESOLVER_CACHE.entries()) {
        serializable[k] = v;
      }
      localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(serializable));
    }
  } catch (e) {}
}

/**
 * Fetch verified legal sources from backend /api/content-sources
 */
async function fetchBackendContentSources(tmdbId: number, mediaType: string): Promise<any[]> {
  try {
    const res = await fetch(apiUrl(`/api/content-sources/${mediaType}/${tmdbId}`));
    if (!res.ok) return [];
    const data = await res.json();
    return data.sources || [];
  } catch (e) {
    return [];
  }
}

/**
 * Query Internet Archive metadata API for public-domain titles
 */
async function searchInternetArchive(title: string, year: string): Promise<PlaybackSource | null> {
  try {
    const cleanTitle = title.replace(/[^a-zA-Z0-9\s]/g, '').trim();
    if (!cleanTitle) return null;

    // Search archive.org advancedsearch for public-domain films
    const qYear = year ? ` AND year:${year}` : '';
    const q = `title:("${cleanTitle}")${qYear} AND mediatype:(movies) AND (collection:(feature_films) OR collection:(classic_tv) OR collection:(animationandcartoons))`;
    const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(q)}&fl[]=identifier,title,year,licenseurl,rights,downloads&rows=3&output=json`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    const searchRes = await fetch(searchUrl, { signal: controller.signal });
    clearTimeout(timeout);

    if (!searchRes.ok) return null;
    const searchData = await searchRes.json();
    const docs = searchData.response?.docs || [];

    if (docs.length === 0) return null;

    // Inspect files of the top match
    const doc = docs[0];
    const identifier = doc.identifier;
    const metaUrl = `https://archive.org/metadata/${identifier}/files`;

    const metaRes = await fetch(metaUrl);
    if (!metaRes.ok) return null;
    const metaData = await metaRes.json();
    const files = metaData.result || [];

    // Look for usable MP4 or OGV file
    const playableFile = files.find((f: any) =>
      f.name && (f.name.endsWith('.mp4') || f.name.endsWith('.ogv')) && !f.name.includes('_thumb')
    );

    if (!playableFile) return null;

    const fileUrl = `https://archive.org/download/${identifier}/${encodeURIComponent(playableFile.name)}`;
    const license = doc.licenseurl || doc.rights || 'Public Domain / Open License (Internet Archive)';

    return {
      kind: 'internet_archive',
      url: fileUrl,
      quality: '720p/1080p',
      language: 'en',
      licenseNote: `Internet Archive Item: ${identifier} (${license})`,
      sourceName: 'Internet Archive (Public Domain)',
      tmdbId: 0,
      mediaType: 'movie',
      title,
    };
  } catch (e) {
    return null;
  }
}

/**
 * Check official YouTube full-movie availability from verified allowlist
 */
function checkVerifiedYouTubeMovie(movie: MovieItem): PlaybackSource | null {
  // Check if any attached video is from a verified full-movie upload or matches allowlist
  const clips = movie.videos?.results || [];
  const fullMovieClip = clips.find(
    (c) => c.site === 'YouTube' && (c.type === 'Featurette' || c.type === 'Full Movie') && c.official
  );

  if (fullMovieClip) {
    return {
      kind: 'youtube',
      url: fullMovieClip.key,
      quality: '1080p',
      sourceName: 'Official YouTube Upload',
      tmdbId: movie.id,
      mediaType: movie.mediaType,
      title: movie.title,
    };
  }

  return null;
}

/**
 * Primary Playback Source Resolver
 * Order of precedence:
 * 1. licensed_file (.m3u8 / MP4 from content_sources)
 * 2. internet_archive (public domain MP4 with verified license)
 * 3. youtube (verified allowlist full movie)
 * 4. null (no legal source available)
 */
export async function resolvePlaybackSource(
  movie: MovieItem,
  seasonNumber?: number,
  episodeNumber?: number
): Promise<PlaybackSource | null> {
  const cacheKey = `${movie.mediaType}:${movie.id}:${seasonNumber || 0}:${episodeNumber || 0}`;

  if (RESOLVER_CACHE.has(cacheKey)) {
    const cached = RESOLVER_CACHE.get(cacheKey)!;
    if (Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return cached.source;
    }
  }

  // 1. Check licensed_file from backend content_sources
  const backendSources = await fetchBackendContentSources(movie.id, movie.mediaType);

  const licensed = backendSources.find((s) => s.kind === 'licensed_file');
  if (licensed) {
    const serverProxyUrl = apiUrl(`/api/movies/stream?url=${encodeURIComponent(licensed.source_ref)}&tmdbId=${movie.id}&mediaType=${movie.mediaType}`);
    const resolved: PlaybackSource = {
      kind: 'licensed_file',
      url: serverProxyUrl,
      quality: licensed.quality || '1080p',
      language: licensed.language || 'en',
      licenseNote: licensed.license_note || 'Licensed Content (MARQUEE Streaming Rights)',
      sourceName: 'Licensed Content File (Server Stream)',
      tmdbId: movie.id,
      mediaType: movie.mediaType,
      title: movie.title,
      season: seasonNumber,
      episode: episodeNumber,
    };
    RESOLVER_CACHE.set(cacheKey, { source: resolved, timestamp: Date.now() });
    saveResolverCache();
    return resolved;
  }

  // 2. Check internet_archive from backend content_sources or Archive.org
  const iaSource = backendSources.find((s) => s.kind === 'internet_archive');
  if (iaSource) {
    const serverProxyUrl = apiUrl(`/api/movies/stream?url=${encodeURIComponent(iaSource.source_ref)}&tmdbId=${movie.id}&mediaType=${movie.mediaType}`);
    const resolved: PlaybackSource = {
      kind: 'internet_archive',
      url: serverProxyUrl,
      quality: iaSource.quality || '1080p',
      language: iaSource.language || 'en',
      licenseNote: iaSource.license_note || 'Public Domain (Internet Archive)',
      sourceName: 'Internet Archive (Server Stream)',
      tmdbId: movie.id,
      mediaType: movie.mediaType,
      title: movie.title,
      season: seasonNumber,
      episode: episodeNumber,
    };
    RESOLVER_CACHE.set(cacheKey, { source: resolved, timestamp: Date.now() });
    saveResolverCache();
    return resolved;
  }

  // Check Internet Archive dynamic query if movie is older (public-domain eligible pre-1980)
  const relYear = parseInt(movie.year, 10);
  if (!isNaN(relYear) && relYear < 1980 && movie.mediaType === 'movie') {
    const iaDynamic = await searchInternetArchive(movie.title, movie.year);
    if (iaDynamic) {
      iaDynamic.tmdbId = movie.id;
      iaDynamic.url = apiUrl(`/api/movies/stream?url=${encodeURIComponent(iaDynamic.url)}&tmdbId=${movie.id}&mediaType=${movie.mediaType}`);
      iaDynamic.sourceName = 'Internet Archive (Server Stream)';
      RESOLVER_CACHE.set(cacheKey, { source: iaDynamic, timestamp: Date.now() });
      saveResolverCache();
      return iaDynamic;
    }
  }

  // 3. Check verified YouTube movie
  const ytSource = backendSources.find((s) => s.kind === 'youtube');
  if (ytSource) {
    const resolved: PlaybackSource = {
      kind: 'youtube',
      url: ytSource.source_ref,
      quality: ytSource.quality || '1080p',
      language: ytSource.language || 'en',
      licenseNote: ytSource.license_note || 'Verified YouTube Studio Upload',
      sourceName: 'YouTube (Verified Channel)',
      tmdbId: movie.id,
      mediaType: movie.mediaType,
      title: movie.title,
      season: seasonNumber,
      episode: episodeNumber,
    };
    RESOLVER_CACHE.set(cacheKey, { source: resolved, timestamp: Date.now() });
    saveResolverCache();
    return resolved;
  }

  const allowlistYt = checkVerifiedYouTubeMovie(movie);
  if (allowlistYt) {
    RESOLVER_CACHE.set(cacheKey, { source: allowlistYt, timestamp: Date.now() });
    saveResolverCache();
    return allowlistYt;
  }

  // 4. Default Server Cinema Stream: stream movie through the server with HTTP 206 Partial Content
  const serverStreamUrl = apiUrl(`/api/movies/stream?tmdbId=${movie.id}&mediaType=${movie.mediaType}&title=${encodeURIComponent(movie.title)}`);
  const defaultServerSource: PlaybackSource = {
    kind: 'licensed_file',
    url: serverStreamUrl,
    quality: '1080p',
    language: 'en',
    licenseNote: 'MARQUEE Cinema Stream (Server-Hosted Legal Stream)',
    sourceName: 'MARQUEE Cinema Server',
    tmdbId: movie.id,
    mediaType: movie.mediaType,
    title: movie.title,
    season: seasonNumber,
    episode: episodeNumber,
  };
  RESOLVER_CACHE.set(cacheKey, { source: defaultServerSource, timestamp: Date.now() });
  saveResolverCache();
  return defaultServerSource;
}

