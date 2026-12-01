import { Router, Request, Response } from 'express';
import { SONGS_CATALOG } from '../data/songsData.js';
import type { Song } from '../types/index.js';

export const songsRouter = Router();
export type SongCatalogItem = Song;
export const BACKEND_SONGS_CATALOG: SongCatalogItem[] = SONGS_CATALOG;


// GET /api/songs - List all songs with filtering and search
songsRouter.get('/', (req: Request, res: Response) => {
  const { genre, language, search, limit } = req.query;
  let results = [...BACKEND_SONGS_CATALOG];

  if (genre && typeof genre === 'string') {
    results = results.filter((s) => s.genre.toLowerCase() === genre.toLowerCase());
  }

  if (language && typeof language === 'string') {
    results = results.filter((s) => s.language?.toLowerCase() === language.toLowerCase());
  }

  if (search && typeof search === 'string') {
    const q = search.toLowerCase();
    results = results.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.artist.toLowerCase().includes(q) ||
        s.album.toLowerCase().includes(q)
    );
  }

  if (limit) {
    const parsedLimit = parseInt(String(limit), 10);
    if (!isNaN(parsedLimit) && parsedLimit > 0) {
      results = results.slice(0, parsedLimit);
    }
  }

  res.json({
    total: results.length,
    songs: results
  });
});

// GET /api/songs/trending - Popular & Trending Hindi Songs
songsRouter.get('/trending', (_req: Request, res: Response) => {
  const trending = [...BACKEND_SONGS_CATALOG].sort((a, b) => (b.viewCount || 0) - (a.viewCount || 0));
  res.json({
    title: 'Popular & Trending Hindi Songs',
    songs: trending
  });
});

// GET /api/songs/all-time - All Time Hindi Hits
songsRouter.get('/all-time', (_req: Request, res: Response) => {
  res.json({
    songs: BACKEND_SONGS_CATALOG
  });
});

// GET /api/songs/:id - Specific song details
songsRouter.get('/:id', (req: Request, res: Response): void => {
  const { id } = req.params;
  const song = BACKEND_SONGS_CATALOG.find(
    (s) => s.id === id || s.canonicalTrackId === id || s.youtubeId === id
  );

  if (!song) {
    res.status(404).json({ error: 'Song not found' });
    return;
  }

  res.json({ song });
});

// GET /api/songs/:id/lyrics - Lyrics for a specific song
songsRouter.get('/:id/lyrics', (req: Request, res: Response): void => {
  const { id } = req.params;
  const song = BACKEND_SONGS_CATALOG.find(
    (s) => s.id === id || s.canonicalTrackId === id || s.youtubeId === id
  );

  if (!song || !song.lyrics) {
    res.status(404).json({ error: 'Lyrics not found for this song' });
    return;
  }

  res.json({
    trackId: song.id,
    lyrics: song.lyrics
  });
});

// GET /api/songs/:id/radio - Similar tracks for continuous radio autoplay
songsRouter.get('/:id/radio', (req: Request, res: Response): void => {
  const { id } = req.params;
  const seedSong = BACKEND_SONGS_CATALOG.find(
    (s) => s.id === id || s.canonicalTrackId === id || s.youtubeId === id
  );

  let similar = BACKEND_SONGS_CATALOG.filter(
    (s) => s.id !== id && s.canonicalTrackId !== id
  );

  if (seedSong) {
    similar.sort((a, b) => {
      const aScore = (a.genre === seedSong.genre ? 2 : 0) + (a.artist === seedSong.artist ? 3 : 0);
      const bScore = (b.genre === seedSong.genre ? 2 : 0) + (b.artist === seedSong.artist ? 3 : 0);
      return bScore - aScore;
    });
  }

  res.json({
    seedTrackId: id,
    radioQueue: similar
  });
});
