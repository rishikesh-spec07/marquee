// movieServers.ts - Cinema Stream Server Adapters
// Supports Server 1 through Server 6 with instant direct CDN and multi-audio support

export interface MovieServer {
  id: string;
  serverNumber: number;
  name: string;
  shortName: string;
  badge: string;
  description: string;
  color: string;
  getUrl: (
    tmdbId: number | string,
    mediaType?: 'movie' | 'tv' | 'animation',
    season?: number,
    episode?: number
  ) => string;
}

export const MOVIE_SERVERS: MovieServer[] = [
  {
    id: 'server-1',
    serverNumber: 1,
    name: 'Server 1 (VidSrc Net - Multi Audio)',
    shortName: 'Server 1: VidSrc Net',
    badge: 'Multi Audio',
    description: 'Primary server with built-in multi-audio/subtitles.',
    color: '#3b82f6', // Blue
    getUrl: (tmdbId, mediaType = 'movie', season = 1, episode = 1) =>
      mediaType === 'tv' || mediaType === 'animation'
        ? `https://vidsrc.net/embed/tv/${tmdbId}/${season}/${episode}`
        : `https://vidsrc.net/embed/movie/${tmdbId}`,
  },
  {
    id: 'server-2',
    serverNumber: 2,
    name: 'Server 2 (VidSrc TO - Ultra Fast)',
    shortName: 'Server 2: VidSrc TO',
    badge: 'Ultra Fast',
    description: 'Instant direct CDN buffer.',
    color: '#10b981', // Emerald
    getUrl: (tmdbId, mediaType = 'movie', season = 1, episode = 1) =>
      mediaType === 'tv' || mediaType === 'animation'
        ? `https://vidsrc.to/embed/tv/${tmdbId}/${season}/${episode}`
        : `https://vidsrc.to/embed/movie/${tmdbId}`,
  },
  {
    id: 'server-3',
    serverNumber: 3,
    name: 'Server 3 (VidSrc ME - Hindi Dub)',
    shortName: 'Server 3: VidSrc ME',
    badge: 'Hindi Dub',
    description: 'Supports Hindi audio track/dubbing.',
    color: '#f59e0b', // Amber
    getUrl: (tmdbId, mediaType = 'movie', season = 1, episode = 1) =>
      mediaType === 'tv' || mediaType === 'animation'
        ? `https://vidsrc.me/embed/tv?tmdb=${tmdbId}&season=${season}&episode=${episode}`
        : `https://vidsrc.me/embed/movie?tmdb=${tmdbId}`,
  },
  {
    id: 'server-4',
    serverNumber: 4,
    name: 'Server 4 (2Embed CC)',
    shortName: 'Server 4: 2Embed CC',
    badge: 'Global Mirror',
    description: 'Global mirror backup.',
    color: '#8b5cf6', // Violet
    getUrl: (tmdbId, mediaType = 'movie', season = 1, episode = 1) =>
      mediaType === 'tv' || mediaType === 'animation'
        ? `https://www.2embed.cc/embedtv/${tmdbId}&s=${season}&e=${episode}`
        : `https://www.2embed.cc/embed/${tmdbId}`,
  },
  {
    id: 'server-5',
    serverNumber: 5,
    name: 'Server 5 (AutoEmbed)',
    shortName: 'Server 5: AutoEmbed',
    badge: 'Fast Stream',
    description: 'Fast series and movie stream.',
    color: '#ec4899', // Pink
    getUrl: (tmdbId, mediaType = 'movie', season = 1, episode = 1) =>
      mediaType === 'tv' || mediaType === 'animation'
        ? `https://player.autoembed.cc/embed/tv/${tmdbId}/${season}/${episode}`
        : `https://player.autoembed.cc/embed/movie/${tmdbId}`,
  },
  {
    id: 'server-6',
    serverNumber: 6,
    name: 'Server 6 (VidSrc NL)',
    shortName: 'Server 6: VidSrc NL',
    badge: 'EU High-Speed',
    description: 'EU high-speed mirror.',
    color: '#06b6d4', // Cyan
    getUrl: (tmdbId, mediaType = 'movie', season = 1, episode = 1) =>
      mediaType === 'tv' || mediaType === 'animation'
        ? `https://vidsrc.nl/embed/tv/${tmdbId}/${season}/${episode}`
        : `https://vidsrc.nl/embed/movie/${tmdbId}`,
  },
];

export const DEFAULT_MOVIE_SERVER = MOVIE_SERVERS[0];
