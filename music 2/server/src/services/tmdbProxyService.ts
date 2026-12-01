import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
const CACHE_FILE = path.join(DATA_DIR, 'tmdb_cache.json');

// TTL definitions in milliseconds
const TTL_CONFIG = 7 * 24 * 60 * 60 * 1000;    // 7 days
const TTL_DETAILS = 24 * 60 * 60 * 1000;       // 24 hours
const TTL_LISTS = 6 * 60 * 60 * 1000;          // 6 hours

const TMDB_PRIMARY = 'https://api.tmdb.org/3';
const TMDB_FALLBACK = 'https://api.themoviedb.org/3';

interface CacheEntry {
  expiresAt: number;
  data: any;
}

// In-memory cache + persistent fallback
const memoryCache = new Map<string, CacheEntry>();
const inFlightRequests = new Map<string, Promise<any>>();

// Load persistent cache from disk
function loadCache(): void {
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const content = fs.readFileSync(CACHE_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      const now = Date.now();
      for (const [key, entry] of Object.entries(parsed as Record<string, CacheEntry>)) {
        if (entry.expiresAt > now) {
          memoryCache.set(key, entry);
        }
      }
    }
  } catch (e: any) {
    console.warn('[TMDB Cache] Could not load persisted cache:', e?.message);
  }
}

let saveTimer: any = null;
function scheduleSaveCache(): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
      const serializable: Record<string, CacheEntry> = {};
      const now = Date.now();
      for (const [k, v] of memoryCache.entries()) {
        if (v.expiresAt > now) {
          serializable[k] = v;
        }
      }
      fs.writeFileSync(CACHE_FILE, JSON.stringify(serializable), 'utf-8');
    } catch (e: any) {
      console.warn('[TMDB Cache] Could not save cache to disk:', e?.message);
    }
  }, 2000);
}

loadCache();

/**
 * Whitelist check for allowed TMDB endpoints
 */
export function isAllowedEndpoint(cleanPath: string): boolean {
  const allowedPatterns = [
    /^configuration$/,
    /^genre\/(movie|tv)\/list$/,
    /^trending\/(movie|tv)\/(day|week)$/,
    /^movie\/(popular|top_rated|now_playing|upcoming)$/,
    /^tv\/(popular|top_rated|on_the_air|airing_today)$/,
    /^discover\/(movie|tv)$/,
    /^search\/(multi|movie|tv)$/,
    /^movie\/\d+$/,
    /^movie\/\d+\/watch\/providers$/,
    /^movie\/\d+\/videos$/,
    /^movie\/\d+\/credits$/,
    /^movie\/\d+\/similar$/,
    /^movie\/\d+\/recommendations$/,
    /^tv\/\d+$/,
    /^tv\/\d+\/watch\/providers$/,
    /^tv\/\d+\/season\/\d+$/,
  ];

  return allowedPatterns.some((pattern) => pattern.test(cleanPath));
}

function determineTtl(cleanPath: string): number {
  if (cleanPath === 'configuration') return TTL_CONFIG;
  if (/^(movie|tv)\/\d+($|\/season\/\d+$)/.test(cleanPath)) return TTL_DETAILS;
  return TTL_LISTS;
}

/**
 * Filter and prune fields from TMDB responses to return only UI-necessary fields
 */
function pruneItem(item: any): any {
  if (!item || typeof item !== 'object') return item;
  return {
    id: item.id,
    title: item.title || item.name || '',
    name: item.name || item.title || '',
    original_title: item.original_title || item.original_name || '',
    overview: item.overview || '',
    poster_path: item.poster_path || null,
    backdrop_path: item.backdrop_path || null,
    release_date: item.release_date || item.first_air_date || '',
    first_air_date: item.first_air_date || item.release_date || '',
    vote_average: typeof item.vote_average === 'number' ? Number(item.vote_average.toFixed(1)) : 0,
    vote_count: item.vote_count || 0,
    genre_ids: Array.isArray(item.genre_ids) ? item.genre_ids : (item.genres ? item.genres.map((g: any) => g.id) : []),
    genres: Array.isArray(item.genres) ? item.genres : undefined,
    media_type: item.media_type || (item.first_air_date ? 'tv' : 'movie'),
    original_language: item.original_language || '',
    popularity: item.popularity || 0,
  };
}

export function pruneTmdbResponse(cleanPath: string, raw: any): any {
  if (!raw || typeof raw !== 'object') return raw;

  // 1. Lists with results array
  if (Array.isArray(raw.results)) {
    return {
      page: raw.page || 1,
      total_pages: Math.min(raw.total_pages || 1, 500),
      total_results: raw.total_results || 0,
      results: raw.results.map(pruneItem),
    };
  }

  // 2. Configuration
  if (cleanPath === 'configuration') {
    return {
      images: {
        base_url: raw.images?.base_url || 'http://image.tmdb.org/t/p/',
        secure_base_url: raw.images?.secure_base_url || 'https://image.tmdb.org/t/p/',
        backdrop_sizes: raw.images?.backdrop_sizes || ['w300', 'w780', 'w1280', 'original'],
        poster_sizes: raw.images?.poster_sizes || ['w92', 'w154', 'w185', 'w342', 'w500', 'w780', 'original'],
        profile_sizes: raw.images?.profile_sizes || ['w45', 'w185', 'h632', 'original'],
        still_sizes: raw.images?.still_sizes || ['w92', 'w185', 'w300', 'original'],
      },
    };
  }

  // 3. Watch providers
  if (cleanPath.endsWith('/watch/providers')) {
    const results: Record<string, any> = {};
    if (raw.results && typeof raw.results === 'object') {
      for (const [country, val] of Object.entries(raw.results as Record<string, any>)) {
        results[country] = {
          link: val.link || '',
          flatrate: (val.flatrate || []).map((p: any) => ({
            provider_id: p.provider_id,
            provider_name: p.provider_name,
            logo_path: p.logo_path,
          })),
          free: (val.free || []).map((p: any) => ({
            provider_id: p.provider_id,
            provider_name: p.provider_name,
            logo_path: p.logo_path,
          })),
          ads: (val.ads || []).map((p: any) => ({
            provider_id: p.provider_id,
            provider_name: p.provider_name,
            logo_path: p.logo_path,
          })),
          rent: (val.rent || []).map((p: any) => ({
            provider_id: p.provider_id,
            provider_name: p.provider_name,
            logo_path: p.logo_path,
          })),
          buy: (val.buy || []).map((p: any) => ({
            provider_id: p.provider_id,
            provider_name: p.provider_name,
            logo_path: p.logo_path,
          })),
        };
      }
    }
    return { id: raw.id, results };
  }

  // 4. TV Season Details
  if (/\/season\/\d+$/.test(cleanPath)) {
    return {
      id: raw.id,
      season_number: raw.season_number,
      name: raw.name,
      overview: raw.overview,
      poster_path: raw.poster_path,
      episodes: (raw.episodes || []).map((ep: any) => ({
        id: ep.id,
        name: ep.name,
        overview: ep.overview,
        episode_number: ep.episode_number,
        season_number: ep.season_number,
        still_path: ep.still_path,
        runtime: ep.runtime || 0,
        vote_average: ep.vote_average ? Number(ep.vote_average.toFixed(1)) : 0,
        air_date: ep.air_date || '',
      })),
    };
  }

  // 5. Movie / TV Item Details
  const base = pruneItem(raw);
  const details: any = {
    ...base,
    tagline: raw.tagline || '',
    status: raw.status || '',
    runtime: raw.runtime || (Array.isArray(raw.episode_run_time) && raw.episode_run_time[0]) || 0,
    number_of_seasons: raw.number_of_seasons || (raw.seasons ? raw.seasons.length : 0),
    number_of_episodes: raw.number_of_episodes || 0,
    seasons: (raw.seasons || []).map((s: any) => ({
      id: s.id,
      name: s.name,
      overview: s.overview,
      season_number: s.season_number,
      episode_count: s.episode_count,
      poster_path: s.poster_path,
    })),
  };

  // Append to response: videos
  if (raw.videos?.results) {
    details.videos = {
      results: raw.videos.results
        .filter((v: any) => v.site === 'YouTube')
        .map((v: any) => ({
          id: v.id,
          key: v.key,
          name: v.name,
          site: v.site,
          type: v.type,
          official: Boolean(v.official),
        })),
    };
  }

  // Append to response: credits
  if (raw.credits) {
    details.credits = {
      cast: (raw.credits.cast || []).slice(0, 20).map((c: any) => ({
        id: c.id,
        name: c.name,
        character: c.character,
        profile_path: c.profile_path,
      })),
      crew: (raw.credits.crew || [])
        .filter((cr: any) => ['Director', 'Writer', 'Producer', 'Creator', 'Screenplay'].includes(cr.job))
        .slice(0, 10)
        .map((cr: any) => ({
          id: cr.id,
          name: cr.name,
          job: cr.job,
        })),
    };
  }

  // Append to response: similar & recommendations
  if (raw.similar?.results) {
    details.similar = { results: raw.similar.results.slice(0, 15).map(pruneItem) };
  }
  if (raw.recommendations?.results) {
    details.recommendations = { results: raw.recommendations.results.slice(0, 15).map(pruneItem) };
  }

  // Release dates (for certifications/age ratings)
  if (raw.release_dates?.results) {
    const inCert = raw.release_dates.results.find((r: any) => r.iso_3166_1 === 'IN') || raw.release_dates.results.find((r: any) => r.iso_3166_1 === 'US');
    if (inCert && inCert.release_dates?.[0]?.certification) {
      details.certification = inCert.release_dates[0].certification;
    }
  }

  return details;
}

/**
 * Fetch from TMDB with retry on 429/5xx and domain fallback
 */
async function fetchWithRetry(url: string, headers: Record<string, string>, retries = 3): Promise<any> {
  let attempt = 0;
  let lastError: any = null;

  while (attempt < retries) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6500);

      const response = await fetch(url, {
        headers,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (response.status === 429 || (response.status >= 500 && response.status <= 504)) {
        attempt++;
        const backoff = Math.pow(2, attempt) * 400 + Math.random() * 200;
        await new Promise((res) => setTimeout(res, backoff));
        continue;
      }

      if (!response.ok) {
        const text = await response.text();
        throw new Error(`TMDB HTTP ${response.status}: ${text}`);
      }

      return await response.json();
    } catch (err: any) {
      lastError = err;
      attempt++;
      if (attempt < retries) {
        await new Promise((res) => setTimeout(res, 500 * attempt));
      }
    }
  }

  throw lastError || new Error('TMDB request failed after maximum retries');
}

/**
 * Main Proxy Handler: checks cache, handles deduplication, queries TMDB, prunes & caches
 */
export async function queryTmdb(endpointPath: string, queryParams: Record<string, any>): Promise<any> {
  const cleanPath = endpointPath.replace(/^\/+|\/+$/g, '');

  if (!isAllowedEndpoint(cleanPath)) {
    throw new Error(`Endpoint '${cleanPath}' is not permitted by TMDB security whitelist`);
  }

  // Ensure adult content is strictly filtered per requirements
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(queryParams)) {
    if (v !== undefined && v !== null && k !== 'api_key' && k !== 'include_adult') {
      params.set(k, String(v));
    }
  }
  params.set('include_adult', 'false');

  // Build cache key
  const cacheKey = `${cleanPath}?${params.toString()}`;

  // Check in-memory / persistent cache
  const cached = memoryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  // Request de-duplication: reuse in-flight promise if an identical query is currently executing
  if (inFlightRequests.has(cacheKey)) {
    return inFlightRequests.get(cacheKey);
  }

  const tmdbKey = config.tmdb.apiKey;
  const tmdbToken = config.tmdb.readToken;

  if (!tmdbToken?.trim() && !tmdbKey?.trim()) {
    throw new Error('TMDB API credentials are missing. Set TMDB_API_READ_TOKEN or TMDB_API_KEY in server/.env.');
  }

  const headers: Record<string, string> = {
    'Accept': 'application/json',
  };

  if (tmdbToken && tmdbToken.trim()) {
    headers['Authorization'] = `Bearer ${tmdbToken.trim()}`;
  } else {
    params.set('api_key', tmdbKey.trim());
  }

  const queryUrl = `${TMDB_PRIMARY}/${cleanPath}?${params.toString()}`;
  const fallbackUrl = `${TMDB_FALLBACK}/${cleanPath}?${params.toString()}`;

  const fetchPromise = (async () => {
    try {
      let rawData: any;
      try {
        rawData = await fetchWithRetry(queryUrl, headers);
      } catch (primaryErr: any) {
        console.warn(`[TMDB] Primary domain failed (${primaryErr.message}), falling back to ${TMDB_FALLBACK}`);
        rawData = await fetchWithRetry(fallbackUrl, headers);
      }

      const pruned = pruneTmdbResponse(cleanPath, rawData);
      const ttl = determineTtl(cleanPath);

      memoryCache.set(cacheKey, {
        expiresAt: Date.now() + ttl,
        data: pruned,
      });

      scheduleSaveCache();
      return pruned;
    } finally {
      inFlightRequests.delete(cacheKey);
    }
  })();

  inFlightRequests.set(cacheKey, fetchPromise);
  return fetchPromise;
}

