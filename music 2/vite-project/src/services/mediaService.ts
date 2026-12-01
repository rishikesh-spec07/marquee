import { HERO_MOVIES, RECOMMENDATIONS, CATEGORY_MOVIES_MAP } from '../data/moviesData';
import type { Movie } from '../types';
import { apiUrl } from './apiClient';

// Image base paths from TMDB configuration
export const TMDB_POSTER_BASE_W342 = 'https://image.tmdb.org/t/p/w342';
export const TMDB_POSTER_BASE_W500 = 'https://image.tmdb.org/t/p/w500';
export const TMDB_BACKDROP_BASE_W1280 = 'https://image.tmdb.org/t/p/w1280';
export const TMDB_BACKDROP_BASE_ORIGINAL = 'https://image.tmdb.org/t/p/original';
export const TMDB_PROFILE_BASE_W185 = 'https://image.tmdb.org/t/p/w185';
export const TMDB_STILL_BASE_W300 = 'https://image.tmdb.org/t/p/w300';

export interface WatchProviderItem {
  provider_id: number;
  provider_name: string;
  logo_path: string | null;
}

export interface WatchProvidersData {
  link?: string;
  flatrate?: WatchProviderItem[];
  free?: WatchProviderItem[];
  ads?: WatchProviderItem[];
  rent?: WatchProviderItem[];
  buy?: WatchProviderItem[];
}

export interface VideoClip {
  id: string;
  key: string;
  name: string;
  site: string;
  type: string;
  official: boolean;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profile_path: string | null;
}

export interface CrewMember {
  id: number;
  name: string;
  job: string;
}

export interface TVSeasonEpisode {
  id: number;
  name: string;
  overview: string;
  episode_number: number;
  season_number: number;
  still_path: string | null;
  runtime: number;
  vote_average: number;
  air_date: string;
}

export interface TVSeasonInfo {
  id: number;
  season_number: number;
  name: string;
  overview: string;
  poster_path: string | null;
  episodes: TVSeasonEpisode[];
}

export interface MovieItem {
  id: number;
  title: string;
  name?: string;
  overview: string;
  poster_path: string | null;
  backdrop_path: string | null;
  release_date: string;
  first_air_date?: string;
  vote_average: number;
  vote_count?: number;
  genre_ids: number[];
  genres?: Array<{ id: number; name: string }>;
  tagline?: string;
  runtime?: number;
  status?: string;
  certification?: string;
  number_of_seasons?: number;
  number_of_episodes?: number;
  seasons?: Array<{
    id: number;
    name: string;
    overview: string;
    season_number: number;
    episode_count: number;
    poster_path: string | null;
  }>;
  videos?: { results: VideoClip[] };
  credits?: { cast: CastMember[]; crew: CrewMember[] };
  similar?: { results: MovieItem[] };
  recommendations?: { results: MovieItem[] };
  watch_providers?: Record<string, WatchProvidersData>;
  // Derived helpers
  posterUrl: string | null;
  backdropUrl: string | null;
  year: string;
  rating: string;
  mediaType: 'movie' | 'animation' | 'tv';
  category?: string;
}

/**
 * Normalizes raw TMDB items into clean MovieItem objects
 */
export function normalizeMovieItem(raw: any, defaultMediaType: 'movie' | 'animation' | 'tv' = 'movie'): MovieItem {
  const title = raw.title || raw.name || 'Untitled';
  const releaseDate = raw.release_date || raw.first_air_date || '';
  const year = releaseDate ? releaseDate.split('-')[0] : '2024';
  const rating = raw.vote_average ? `${raw.vote_average.toFixed(1)} ★` : 'N/A';
  const posterUrl = raw.poster_path ? `${TMDB_POSTER_BASE_W500}${raw.poster_path}` : null;
  const backdropUrl = raw.backdrop_path ? `${TMDB_BACKDROP_BASE_W1280}${raw.backdrop_path}` : null;
  const isAnim = raw.genre_ids?.includes(16) || raw.genres?.some((g: any) => g.id === 16) || defaultMediaType === 'animation';
  const isTv = defaultMediaType === 'tv' || raw.media_type === 'tv' || Boolean(raw.first_air_date && !raw.release_date);

  return {
    id: raw.id,
    title,
    name: raw.name || title,
    overview: raw.overview || 'No overview available.',
    poster_path: raw.poster_path || null,
    backdrop_path: raw.backdrop_path || null,
    release_date: releaseDate,
    first_air_date: raw.first_air_date || releaseDate,
    vote_average: typeof raw.vote_average === 'number' ? Number(raw.vote_average.toFixed(1)) : 0,
    vote_count: raw.vote_count || 0,
    genre_ids: raw.genre_ids || (raw.genres ? raw.genres.map((g: any) => g.id) : []),
    genres: raw.genres,
    tagline: raw.tagline || '',
    runtime: raw.runtime || 0,
    status: raw.status || '',
    certification: raw.certification || '',
    number_of_seasons: raw.number_of_seasons || 0,
    number_of_episodes: raw.number_of_episodes || 0,
    seasons: raw.seasons || [],
    videos: raw.videos,
    credits: raw.credits,
    similar: raw.similar ? { results: raw.similar.results.map((x: any) => normalizeMovieItem(x, defaultMediaType)) } : undefined,
    recommendations: raw.recommendations ? { results: raw.recommendations.results.map((x: any) => normalizeMovieItem(x, defaultMediaType)) } : undefined,
    posterUrl,
    backdropUrl,
    year,
    rating,
    mediaType: isAnim ? 'animation' : isTv ? 'tv' : 'movie',
    category: isAnim ? 'Animation' : isTv ? 'TV Series' : 'Movies',
  };
}

// Convert local Movie type from moviesData to MovieItem format for offline backup
function movieToMovieItem(m: Movie): MovieItem {
  const numericId = m.tmdbId || parseInt(m.id.replace(/\D/g, ''), 10) || Math.floor(Math.random() * 100000);
  const ratingClean = m.rating ? m.rating.replace('★', '').trim() : '4.8';
  const ratingNum = parseFloat(ratingClean);
  const isAnim = m.mediaType === 'animation' || m.category === 'Animation' || m.genre === 'Animation';
  const isTv = m.category === 'TV Series' || m.isTv;

  return {
    id: numericId,
    title: m.title,
    name: m.title,
    overview: m.description || 'No overview available.',
    poster_path: null,
    backdrop_path: null,
    release_date: m.year ? `${m.year}-01-01` : '2024-01-01',
    vote_average: !isNaN(ratingNum) ? (ratingNum <= 5 ? ratingNum * 2 : ratingNum) : 8.5,
    genre_ids: isAnim ? [16] : isTv ? [18] : [],
    posterUrl: m.posterImg || m.poster || null,
    backdropUrl: m.bannerImg || m.posterImg || m.poster || null,
    year: m.year || '2024',
    rating: m.rating || '4.8 ★',
    mediaType: isAnim ? 'animation' : isTv ? 'tv' : 'movie',
    category: m.category || (isAnim ? 'Animation' : isTv ? 'TV Series' : 'Movies'),
  };
}

export function getBuiltInFallbackItems(category: string): MovieItem[] {
  const localList = CATEGORY_MOVIES_MAP[category] || HERO_MOVIES;
  return localList.map(movieToMovieItem);
}

/**
 * Execute request through backend proxy /api/tmdb/*
 */
async function tmdbProxyFetch<T = any>(endpoint: string, params: Record<string, any> = {}, signal?: AbortSignal): Promise<T> {
  const cleanEndpoint = endpoint.replace(/^\/+/, '');
  const searchParams = new URLSearchParams();

  for (const [key, val] of Object.entries(params)) {
    if (val !== undefined && val !== null && val !== '') {
      searchParams.set(key, String(val));
    }
  }

  const queryStr = searchParams.toString();
  const url = apiUrl(`/api/tmdb/${cleanEndpoint}${queryStr ? `?${queryStr}` : ''}`);

  const res = await fetch(url, {
    method: 'GET',
    headers: {
      'Accept': 'application/json',
    },
    signal,
  });

  if (!res.ok) {
    const errorText = await res.text();
    throw new Error(`TMDB Proxy HTTP ${res.status}: ${errorText}`);
  }

  return (await res.json()) as T;
}

// ============================================================================
// MOVIES API ENDPOINTS (Proxy-Backed)
// ============================================================================

export async function getTrendingMovies(timeWindow: 'day' | 'week' = 'day', signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch(`trending/movie/${timeWindow}`, {}, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'movie'));
  } catch (e) {
    console.warn('[mediaService] getTrendingMovies fallback:', e);
    return getBuiltInFallbackItems('Trending Today');
  }
}

export async function getPopularMovies(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('movie/popular', {}, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'movie'));
  } catch (e) {
    console.warn('[mediaService] getPopularMovies fallback:', e);
    return getBuiltInFallbackItems('Popular Movies');
  }
}

export async function getTopRatedMovies(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('movie/top_rated', {}, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'movie'));
  } catch (e) {
    console.warn('[mediaService] getTopRatedMovies fallback:', e);
    return getBuiltInFallbackItems('Top Rated');
  }
}

export async function getNowPlayingMovies(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('movie/now_playing', { region: 'IN' }, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'movie'));
  } catch (e) {
    console.warn('[mediaService] getNowPlayingMovies fallback:', e);
    return getBuiltInFallbackItems('Now Playing');
  }
}

export async function getUpcomingMovies(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('movie/upcoming', { region: 'IN' }, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'movie'));
  } catch (e) {
    console.warn('[mediaService] getUpcomingMovies fallback:', e);
    return getBuiltInFallbackItems('Upcoming');
  }
}

export async function getBollywoodMovies(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('discover/movie', {
      with_original_language: 'hi',
      region: 'IN',
      sort_by: 'popularity.desc',
    }, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'movie'));
  } catch (e) {
    console.warn('[mediaService] getBollywoodMovies fallback:', e);
    return getBuiltInFallbackItems('Bollywood & Hindi Cinema');
  }
}

export async function getRegionalIndianMovies(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('discover/movie', {
      with_original_language: 'te|ta|ml|kn',
      region: 'IN',
      sort_by: 'popularity.desc',
    }, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'movie'));
  } catch (e) {
    console.warn('[mediaService] getRegionalIndianMovies fallback:', e);
    return getBuiltInFallbackItems('Regional Indian Cinema');
  }
}

export async function getHollywoodMovies(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('discover/movie', {
      with_original_language: 'en',
      sort_by: 'popularity.desc',
    }, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'movie'));
  } catch (e) {
    console.warn('[mediaService] getHollywoodMovies fallback:', e);
    return getBuiltInFallbackItems('Hollywood Blockbusters');
  }
}

export async function getMoviesByGenre(genreId: number, page = 1, signal?: AbortSignal): Promise<{ items: MovieItem[]; totalPages: number }> {
  try {
    const data = await tmdbProxyFetch('discover/movie', {
      with_genres: genreId,
      page,
      sort_by: 'popularity.desc',
    }, signal);
    return {
      items: (data.results || []).map((m: any) => normalizeMovieItem(m, 'movie')),
      totalPages: data.total_pages || 1,
    };
  } catch (e) {
    console.warn(`[mediaService] getMoviesByGenre(${genreId}) fallback:`, e);
    return { items: getBuiltInFallbackItems('Trending Today'), totalPages: 1 };
  }
}

export async function searchMovies(query: string, page = 1, signal?: AbortSignal): Promise<{ items: MovieItem[]; totalPages: number }> {
  if (!query || !query.trim()) return { items: [], totalPages: 0 };
  try {
    const data = await tmdbProxyFetch('search/movie', {
      query: query.trim(),
      page,
    }, signal);
    return {
      items: (data.results || []).map((m: any) => normalizeMovieItem(m, 'movie')),
      totalPages: data.total_pages || 1,
    };
  } catch (e) {
    console.warn('[mediaService] searchMovies fallback:', e);
    const q = query.toLowerCase();
    const fallback = HERO_MOVIES.filter((m) => m.title.toLowerCase().includes(q) || (m.genre && m.genre.toLowerCase().includes(q))).map(movieToMovieItem);
    return { items: fallback, totalPages: 1 };
  }
}

// ============================================================================
// ANIMATION & ANIME API ENDPOINTS (Genre 16)
// ============================================================================

export async function getTrendingAnimation(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('discover/movie', {
      with_genres: 16,
      sort_by: 'popularity.desc',
    }, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'animation'));
  } catch (e) {
    console.warn('[mediaService] getTrendingAnimation fallback:', e);
    return getBuiltInFallbackItems('Animation');
  }
}

export async function getAnimeMovies(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('discover/movie', {
      with_genres: 16,
      with_original_language: 'ja',
      sort_by: 'popularity.desc',
    }, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'animation'));
  } catch (e) {
    console.warn('[mediaService] getAnimeMovies fallback:', e);
    return getBuiltInFallbackItems('Anime & Manga Universe');
  }
}

export async function getTopRatedAnime(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('discover/movie', {
      with_genres: 16,
      with_original_language: 'ja',
      sort_by: 'vote_average.desc',
      'vote_count.gte': 80,
    }, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'animation'));
  } catch (e) {
    console.warn('[mediaService] getTopRatedAnime fallback:', e);
    return getBuiltInFallbackItems('Anime & Manga Universe');
  }
}

export async function getFamilyAnimation(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('discover/movie', {
      with_genres: '16,10751',
      sort_by: 'popularity.desc',
    }, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'animation'));
  } catch (e) {
    console.warn('[mediaService] getFamilyAnimation fallback:', e);
    return getBuiltInFallbackItems('Pixar & Disney Family Magic');
  }
}

export async function getDubbedAnimation(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('discover/movie', {
      with_genres: 16,
      region: 'IN',
      sort_by: 'popularity.desc',
    }, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'animation'));
  } catch (e) {
    console.warn('[mediaService] getDubbedAnimation fallback:', e);
    return getBuiltInFallbackItems('Animation');
  }
}

export async function getAnimatedSeries(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('discover/tv', {
      with_genres: 16,
      sort_by: 'popularity.desc',
    }, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'tv'));
  } catch (e) {
    console.warn('[mediaService] getAnimatedSeries fallback:', e);
    return getBuiltInFallbackItems('TV Series');
  }
}

export async function getAnimationNewReleases(signal?: AbortSignal): Promise<MovieItem[]> {
  try {
    const data = await tmdbProxyFetch('discover/movie', {
      with_genres: 16,
      sort_by: 'primary_release_date.desc',
      'vote_count.gte': 20,
    }, signal);
    return (data.results || []).map((m: any) => normalizeMovieItem(m, 'animation'));
  } catch (e) {
    console.warn('[mediaService] getAnimationNewReleases fallback:', e);
    return getBuiltInFallbackItems('New Releases');
  }
}

export async function getAnimationByGenre(genreId: number, page = 1, signal?: AbortSignal): Promise<{ items: MovieItem[]; totalPages: number }> {
  try {
    const data = await tmdbProxyFetch('discover/movie', {
      with_genres: `16,${genreId}`,
      page,
      sort_by: 'popularity.desc',
    }, signal);
    return {
      items: (data.results || []).map((m: any) => normalizeMovieItem(m, 'animation')),
      totalPages: data.total_pages || 1,
    };
  } catch (e) {
    console.warn(`[mediaService] getAnimationByGenre(${genreId}) fallback:`, e);
    return { items: getBuiltInFallbackItems('Animation'), totalPages: 1 };
  }
}

export async function searchAnimation(query: string, page = 1, signal?: AbortSignal): Promise<{ items: MovieItem[]; totalPages: number }> {
  if (!query || !query.trim()) return { items: [], totalPages: 0 };
  try {
    const data = await tmdbProxyFetch('search/multi', {
      query: query.trim(),
      page,
    }, signal);
    // Filter strictly for animation genre (16) or Japanese anime
    const animationResults = (data.results || []).filter((item: any) => {
      const isGenre16 = (item.genre_ids && item.genre_ids.includes(16)) || (item.genres && item.genres.some((g: any) => g.id === 16));
      const isAnimeOrigin = item.original_language === 'ja';
      return isGenre16 || isAnimeOrigin;
    });

    return {
      items: animationResults.map((m: any) => normalizeMovieItem(m, 'animation')),
      totalPages: data.total_pages || 1,
    };
  } catch (e) {
    console.warn('[mediaService] searchAnimation fallback:', e);
    const q = query.toLowerCase();
    const fallback = HERO_MOVIES.filter((m) => (m.mediaType === 'animation' || m.category === 'Animation') && m.title.toLowerCase().includes(q)).map(movieToMovieItem);
    return { items: fallback, totalPages: 1 };
  }
}

// ============================================================================
// DETAILS, TV SEASONS & WATCH PROVIDERS
// ============================================================================

export async function getMovieDetails(id: number, signal?: AbortSignal): Promise<MovieItem> {
  const data = await tmdbProxyFetch(
    `movie/${id}`,
    { append_to_response: 'videos,credits,similar,recommendations,release_dates,external_ids' },
    signal
  );
  return normalizeMovieItem(data, 'movie');
}

export async function getTVDetails(id: number, signal?: AbortSignal): Promise<MovieItem> {
  const data = await tmdbProxyFetch(
    `tv/${id}`,
    { append_to_response: 'videos,credits,similar,recommendations,external_ids' },
    signal
  );
  return normalizeMovieItem(data, 'tv');
}

export async function getTVSeasonDetails(tvId: number, seasonNumber: number, signal?: AbortSignal): Promise<TVSeasonInfo> {
  const data = await tmdbProxyFetch(`tv/${tvId}/season/${seasonNumber}`, {}, signal);
  return {
    id: data.id,
    season_number: data.season_number,
    name: data.name || `Season ${seasonNumber}`,
    overview: data.overview || '',
    poster_path: data.poster_path,
    episodes: (data.episodes || []).map((ep: any) => ({
      id: ep.id,
      name: ep.name || `Episode ${ep.episode_number}`,
      overview: ep.overview || '',
      episode_number: ep.episode_number,
      season_number: ep.season_number,
      still_path: ep.still_path ? `${TMDB_STILL_BASE_W300}${ep.still_path}` : null,
      runtime: ep.runtime || 0,
      vote_average: ep.vote_average || 0,
      air_date: ep.air_date || '',
    })),
  };
}

export async function getWatchProviders(id: number, mediaType: 'movie' | 'tv' = 'movie', userCountry = 'IN', signal?: AbortSignal): Promise<WatchProvidersData | null> {
  try {
    const data = await tmdbProxyFetch(`${mediaType}/${id}/watch/providers`, {}, signal);
    const countryData = data.results?.[userCountry] || data.results?.['IN'] || data.results?.['US'];
    return countryData || null;
  } catch (e) {
    console.warn(`[mediaService] getWatchProviders(${id}) failed:`, e);
    return null;
  }
}

/**
 * Universal media category loader
 */
export async function getMediaByCategory(
  category: string,
  searchQuery?: string,
  signal?: AbortSignal
): Promise<MovieItem[]> {
  if (searchQuery && searchQuery.trim()) {
    if (category === 'Animation') {
      const res = await searchAnimation(searchQuery, 1, signal);
      return res.items;
    }
    const res = await searchMovies(searchQuery, 1, signal);
    return res.items;
  }

  switch (category) {
    case 'Trending Today':
      return getTrendingMovies('day', signal);
    case 'Popular Movies':
    case 'Popular':
      return getPopularMovies(signal);
    case 'Top Rated':
      return getTopRatedMovies(signal);
    case 'Now Playing':
      return getNowPlayingMovies(signal);
    case 'Upcoming':
      return getUpcomingMovies(signal);
    case 'Bollywood & Hindi Cinema':
      return getBollywoodMovies(signal);
    case 'Regional Indian Cinema':
      return getRegionalIndianMovies(signal);
    case 'Hollywood Blockbusters':
      return getHollywoodMovies(signal);
    case 'Animation':
    case 'Trending Animation':
      return getTrendingAnimation(signal);
    case 'Anime & Manga Universe':
      return getAnimeMovies(signal);
    case 'Top Rated Anime':
      return getTopRatedAnime(signal);
    case 'Pixar & Disney Family Magic':
      return getFamilyAnimation(signal);
    case 'Animated Series':
      return getAnimatedSeries(signal);
    case 'New Releases':
      return getAnimationNewReleases(signal);
    default:
      return getPopularMovies(signal);
  }
}

/**
 * Resolve official trailer YouTube key for a movie
 */
export async function resolveMovieTrailer(movie: { id: number; mediaType?: string; title?: string }): Promise<string | null> {
  try {
    const type = movie.mediaType === 'tv' ? 'tv' : 'movie';
    const details = await tmdbProxyFetch(`${type}/${movie.id}`, { append_to_response: 'videos' });
    const videos: VideoClip[] = details?.videos?.results || [];
    const trailer =
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer' && v.official) ||
      videos.find((v) => v.site === 'YouTube' && v.type === 'Trailer') ||
      videos.find((v) => v.site === 'YouTube' && v.type === 'Teaser') ||
      videos[0];
    return trailer ? trailer.key : null;
  } catch (e) {
    console.warn(`[mediaService] Failed to resolve trailer for movie ${movie.id}:`, e);
    return null;
  }
}
