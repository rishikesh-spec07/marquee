import { Router, Request, Response } from 'express';
import { Readable } from 'stream';
import { BACKEND_SONGS_CATALOG } from './songs.js';
import { isUsingMemoryDb, getPool, mockDb } from '../config/db.js';

export const moviesRouter = Router();

export interface MovieCatalogItem {
  id: string;
  mediaType: 'movie' | 'animation' | 'tv';
  title: string;
  category: string;
  genre: string;
  subTags: string[];
  rating: string;
  duration: string;
  year: string;
  description: string;
  poster: string;
  bannerImg: string;
  posterImg: string;
  videoUrl?: string;
  videoId?: string;
  director?: string;
  cast?: string;
  soundtrackIds?: string[];
}

export const BACKEND_MOVIES_CATALOG: MovieCatalogItem[] = [
  {
    id: 'hero-1',
    mediaType: 'animation',
    title: 'Spider-Man: Across the Spider-Verse',
    category: 'Animation',
    genre: 'Animation',
    subTags: ['Animation', 'Adventure', 'Action'],
    rating: '4.9 ★',
    duration: '2h 20m',
    year: '2023',
    description: 'Miles Morales catapults across the Multiverse, where he encounters a team of Spider-People charged with protecting its very existence.',
    poster: 'https://images.unsplash.com/photo-1635805737707-575885ab0820?w=1200&auto=format&fit=crop&q=80',
    bannerImg: 'https://images.unsplash.com/photo-1635805737707-575885ab0820?w=1200&auto=format&fit=crop&q=80',
    posterImg: 'https://images.unsplash.com/photo-1635805737707-575885ab0820?w=1200&auto=format&fit=crop&q=80',
    videoUrl: 'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4',
    videoId: 'cqGjhVJWtEg',
    director: 'Joaquim Dos Santos, Kemp Powers',
    cast: 'Shameik Moore, Hailee Steinfeld, Oscar Isaac',
    soundtrackIds: ['track-starboy', 'track-blinding-lights']
  },
  {
    id: 'hero-2',
    mediaType: 'movie',
    title: 'Dune: Part Two',
    category: 'Movies',
    genre: 'Sci-Fi',
    subTags: ['Sci-Fi', 'Adventure', 'Drama'],
    rating: '4.8 ★',
    duration: '2h 46m',
    year: '2024',
    description: 'Paul Atreides unites with Chani and the Fremen while seeking revenge against the conspirators who destroyed his family.',
    poster: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1200&auto=format&fit=crop&q=80',
    bannerImg: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1200&auto=format&fit=crop&q=80',
    posterImg: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?w=1200&auto=format&fit=crop&q=80',
    videoUrl: 'https://archive.org/download/Tears-of-Steel/tears_of_steel_720p.mp4',
    videoId: 'Way9Dexny3w',
    director: 'Denis Villeneuve',
    cast: 'Timothée Chalamet, Zendaya, Rebecca Ferguson',
    soundtrackIds: ['track-resonance', 'track-after-dark']
  },
  {
    id: 'hero-3',
    mediaType: 'movie',
    title: 'Oppenheimer',
    category: 'Movies',
    genre: 'Biography',
    subTags: ['Biography', 'Drama', 'History'],
    rating: '4.9 ★',
    duration: '3h 00m',
    year: '2023',
    description: 'The story of American scientist J. Robert Oppenheimer and his role in the development of the atomic bomb.',
    poster: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200&auto=format&fit=crop&q=80',
    bannerImg: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200&auto=format&fit=crop&q=80',
    posterImg: 'https://images.unsplash.com/photo-1451187580459-43490279c0fa?w=1200&auto=format&fit=crop&q=80',
    videoUrl: 'https://archive.org/download/ElephantsDream/ed_1024_512kb.mp4',
    videoId: 'uYPbbksJxIg',
    director: 'Christopher Nolan',
    cast: 'Cillian Murphy, Emily Blunt, Matt Damon',
    soundtrackIds: ['track-midnight-city', 'track-resonance']
  },
  {
    id: 'hero-4',
    mediaType: 'movie',
    title: 'Interstellar',
    category: 'Movies',
    genre: 'Sci-Fi',
    subTags: ['Sci-Fi', 'Drama', 'Adventure'],
    rating: '4.9 ★',
    duration: '2h 49m',
    year: '2014',
    description: 'When Earth becomes uninhabitable in the future, a farmer and ex-NASA pilot, Joseph Cooper, is tasked to pilot a spacecraft.',
    poster: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=1200&auto=format&fit=crop&q=80',
    bannerImg: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=1200&auto=format&fit=crop&q=80',
    posterImg: 'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?w=1200&auto=format&fit=crop&q=80',
    videoUrl: 'https://archive.org/download/Tears-of-Steel/tears_of_steel_720p.mp4',
    videoId: 'zSWdZVtXT7E',
    director: 'Christopher Nolan',
    cast: 'Matthew McConaughey, Anne Hathaway, Jessica Chastain',
    soundtrackIds: ['track-resonance', 'track-after-dark']
  },
  {
    id: 'tv-1',
    mediaType: 'tv',
    title: 'Stranger Things',
    category: 'TV Series',
    genre: 'Mystery',
    subTags: ['Drama', 'Fantasy', 'Horror'],
    rating: '4.8 ★',
    duration: '4 Seasons',
    year: '2022',
    description: 'When a young boy vanishes, a small town uncovers a mystery involving secret experiments and terrifying supernatural forces.',
    poster: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200&auto=format&fit=crop&q=80',
    bannerImg: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200&auto=format&fit=crop&q=80',
    posterImg: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=1200&auto=format&fit=crop&q=80',
    videoUrl: 'https://archive.org/download/ElephantsDream/ed_1024_512kb.mp4',
    videoId: 'b9EkMc79ZSU',
    director: 'The Duffer Brothers',
    cast: 'Millie Bobby Brown, Finn Wolfhard, Winona Ryder',
    soundtrackIds: ['track-after-dark', 'track-resonance']
  },
  {
    id: 'anime-1',
    mediaType: 'animation',
    title: 'Cyberpunk: Edgerunners',
    category: 'Animation',
    genre: 'Cyberpunk',
    subTags: ['Action', 'Sci-Fi', 'Anime'],
    rating: '4.9 ★',
    duration: '10 Episodes',
    year: '2022',
    description: 'A street kid trying to survive in a technology and body modification-obsessed city of the future decides to become an edgerunner.',
    poster: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=1200&auto=format&fit=crop&q=80',
    bannerImg: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=1200&auto=format&fit=crop&q=80',
    posterImg: 'https://images.unsplash.com/photo-1578632767115-351597cf2477?w=1200&auto=format&fit=crop&q=80',
    videoUrl: 'https://archive.org/download/Sintel/sintel-2048-surround.mp4',
    videoId: 'JtqIas3bYhg',
    director: 'Hiroyuki Imaishi',
    cast: 'KENN, Aoi Yuki, Hiroki Touchi',
    soundtrackIds: ['track-midnight-city', 'track-starboy']
  }
];

// Reusable streaming handler with HTTP 206 Partial Content / Range support
async function handleMovieStream(req: Request, res: Response): Promise<void> {
  const directUrl = req.query.url as string | undefined;
  const tmdbId = req.query.tmdbId ? Number(req.query.tmdbId) : undefined;
  const movieId = (req.params.id || req.query.id) as string | undefined;
  const mediaType = (req.query.mediaType || 'movie') as string;

  let streamUrl: string | null = null;

  // 1. Direct URL provided and valid
  if (directUrl && (directUrl.startsWith('http://') || directUrl.startsWith('https://'))) {
    streamUrl = directUrl;
  }

  // 2. Look up in content_sources (DB or in-memory mock)
  if (!streamUrl && tmdbId) {
    try {
      if (isUsingMemoryDb()) {
        const found = mockDb.content_sources?.find(
          (cs: any) => cs.tmdb_id === tmdbId && (cs.media_type === mediaType || !mediaType)
        );
        if (found) streamUrl = found.source_ref;
      } else {
        const pool = getPool();
        const [rows]: any = await pool.query(
          'SELECT source_ref FROM content_sources WHERE tmdb_id = ? AND media_type = ? LIMIT 1',
          [tmdbId, mediaType]
        );
        if (rows && rows.length > 0) streamUrl = rows[0].source_ref;
      }
    } catch (e) {}
  }

  // 3. Look up in BACKEND_MOVIES_CATALOG
  if (!streamUrl && movieId) {
    const catalogItem = BACKEND_MOVIES_CATALOG.find((m) => m.id === movieId);
    if (catalogItem && catalogItem.videoUrl) {
      streamUrl = catalogItem.videoUrl;
    }
  }

  // 4. Default fallback streams by genre / mediaType
  if (!streamUrl) {
    if (mediaType === 'animation') {
      streamUrl = 'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4';
    } else {
      const fallbacks = [
        'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4',
        'https://archive.org/download/Tears-of-Steel/tears_of_steel_720p.mp4',
        'https://archive.org/download/Sintel/sintel-2048-surround.mp4',
        'https://archive.org/download/ElephantsDream/ed_1024_512kb.mp4'
      ];
      const idx = tmdbId ? Math.abs(tmdbId) % fallbacks.length : 0;
      streamUrl = fallbacks[idx];
    }
  }

  try {
    const upstreamHeaders: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': '*/*',
    };

    if (req.headers.range) {
      upstreamHeaders['Range'] = req.headers.range;
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);

    const upstreamRes = await fetch(streamUrl, {
      method: req.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: upstreamHeaders,
      signal: controller.signal
    });
    clearTimeout(timeout);

    // Forward HTTP status code (206 Partial Content or 200 OK)
    res.status(upstreamRes.status);

    const contentType = upstreamRes.headers.get('content-type') || 'video/mp4';
    const contentLength = upstreamRes.headers.get('content-length');
    const contentRange = upstreamRes.headers.get('content-range');

    res.setHeader('Content-Type', contentType);
    if (contentLength) res.setHeader('Content-Length', contentLength);
    if (contentRange) res.setHeader('Content-Range', contentRange);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Content-Length, Accept-Ranges');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    if (req.method === 'HEAD' || !upstreamRes.body) {
      res.end();
      return;
    }

    const nodeStream = Readable.fromWeb(upstreamRes.body as any);
    nodeStream.pipe(res);

    res.on('close', () => {
      nodeStream.destroy();
      controller.abort();
    });
  } catch (err: any) {
    console.error('[MOVIE STREAM ERROR]', err?.message);
    if (!res.headersSent) {
      res.status(502).json({ error: 'Failed to stream video from source' });
    }
  }
}

// GET/HEAD /api/movies/stream - Stream movie through server
moviesRouter.get('/stream', handleMovieStream);
moviesRouter.head('/stream', handleMovieStream);

// GET/HEAD /api/movies/:id/stream - Stream specific movie by id
moviesRouter.get('/:id/stream', handleMovieStream);
moviesRouter.head('/:id/stream', handleMovieStream);

// GET /api/movies - List movies with category filtering
moviesRouter.get('/', (req: Request, res: Response) => {
  const { category, search } = req.query;
  let results = [...BACKEND_MOVIES_CATALOG];

  if (category && typeof category === 'string') {
    results = results.filter((m) => m.category.toLowerCase() === category.toLowerCase());
  }

  if (search && typeof search === 'string') {
    const q = search.toLowerCase();
    results = results.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.genre.toLowerCase().includes(q) ||
        m.subTags.some((t) => t.toLowerCase().includes(q))
    );
  }

  res.json({
    total: results.length,
    movies: results
  });
});

// GET /api/movies/hero - Hero featured movies
moviesRouter.get('/hero', (_req: Request, res: Response) => {
  res.json({
    heroMovies: BACKEND_MOVIES_CATALOG.slice(0, 4)
  });
});

// GET /api/movies/category/:category
moviesRouter.get('/category/:category', (req: Request, res: Response) => {
  const categoryParam = String(req.params.category || '').toLowerCase();
  const filtered = BACKEND_MOVIES_CATALOG.filter(
    (m) => m.category.toLowerCase() === categoryParam
  );
  res.json({
    category: categoryParam,
    movies: filtered
  });
});

// GET /api/movies/:id - Specific movie details
moviesRouter.get('/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const movie = BACKEND_MOVIES_CATALOG.find((m) => m.id === id);

  if (!movie) {
    res.status(404).json({ error: 'Movie not found' });
    return;
  }

  res.json({ movie });
});

// GET /api/movies/:id/soundtracks - Soundtrack songs for this movie
moviesRouter.get('/:id/soundtracks', (req: Request, res: Response): void => {
  const { id } = req.params;
  const movie = BACKEND_MOVIES_CATALOG.find((m) => m.id === id);

  if (!movie) {
    res.status(404).json({ error: 'Movie not found' });
    return;
  }

  const soundtrackIds = movie.soundtrackIds || [];
  const songs = BACKEND_SONGS_CATALOG.filter((s) => soundtrackIds.includes(s.id));

  res.json({
    movieId: movie.id,
    movieTitle: movie.title,
    soundtracks: songs
  });
});

