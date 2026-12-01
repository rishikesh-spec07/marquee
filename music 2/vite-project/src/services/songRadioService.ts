// Song Radio & Related-Song Autoplay Engine (songRadioService.ts)
// Powered by Spotify-Grade Acoustic Vector Distance, Artist Affinity, and Multi-Source Discovery
import { youtubeDataService } from './youtubeDataService';
import { recommendationsStorage } from '../recommendations/storage';
import { recommendationEngine } from '../recommendations/engine';
import { CURATED_YOUTUBE_CHANNELS } from '../config/youtubeChannels';
import type { Song } from '../types';

class SongRadioService {
  private radioPool: Song[] = [];
  private seedTrack: Song | null = null;
  private artistSearchCache = new Map<string, { songs: Song[]; expiresAt: number }>();

  /**
   * Builds an authentic Spotify-style Song Radio queue for a seed track.
   * Priority: Instant Acoustic Vector & Artist Graph Clustering (0ms) -> Supplemental discovery.
   */
  public async generateRadioForTrack(seed: Song, catalog: Song[]): Promise<Song[]> {
    this.seedTrack = seed;

    // 1. Instant Spotify-Grade Radio from Catalog & Acoustic Vibe Matching (0ms latency)
    const catalogRadio = recommendationEngine.getSongRadioQueue(seed, catalog, 20);
    this.radioPool = catalogRadio;

    // If catalog provides a robust queue, return immediately with zero delay
    if (catalogRadio.length >= 8) {
      return catalogRadio;
    }

    // 2. Supplemental External Tracks if catalog is small
    const candidates: Song[] = [...catalogRadio];
    const seenIds = new Set<string>(candidates.map((s) => s.canonicalTrackId || s.id));
    const seedId = seed.canonicalTrackId || seed.id;
    seenIds.add(seedId);

    const seedArtist = seed.artist.toLowerCase();

    // Channel Uploads
    const matchingChannel = CURATED_YOUTUBE_CHANNELS.find(
      (c) => c.name.toLowerCase().includes(seedArtist) || seed.album?.toLowerCase().includes(c.name.toLowerCase())
    );
    if (matchingChannel) {
      try {
        const channelTracks = await youtubeDataService.getChannelUploads(matchingChannel, 15);
        for (const t of channelTracks) {
          const id = t.canonicalTrackId || t.id;
          if (!seenIds.has(id)) {
            seenIds.add(id);
            candidates.push(t);
          }
        }
      } catch (e) {}
    }

    // Cached Artist Tracks
    if (candidates.length < 15 && seed.artist && seed.artist !== 'Unknown Artist') {
      try {
        const artistTracks = await this.getCachedArtistSongs(seed.artist);
        for (const t of artistTracks) {
          const id = t.canonicalTrackId || t.id;
          if (!seenIds.has(id)) {
            seenIds.add(id);
            candidates.push(t);
          }
        }
      } catch (e) {}
    }

    // Score and diversify the pool using Spotify acoustic and artist graph
    const scored = await this.scoreAndDiversifyCandidates(candidates, seed);
    this.radioPool = scored;
    return this.radioPool.slice(0, 20);
  }

  /**
   * Refills the radio queue when remaining items fall below 5.
   */
  public async refillRadioQueue(catalog: Song[]): Promise<Song[]> {
    if (!this.seedTrack) return [];
    if (this.radioPool.length < 10) {
      const more = recommendationEngine.getSongRadioQueue(this.seedTrack, catalog, 20);
      const existing = new Set(this.radioPool.map((s) => s.canonicalTrackId || s.id));
      const fresh = more.filter((s) => !existing.has(s.canonicalTrackId || s.id));
      this.radioPool = [...this.radioPool, ...fresh];
    }
    return this.radioPool;
  }

  /**
   * Scores candidates using Spotify Acoustic Euclidean Similarity, Artist Affinity, and Diversity constraints.
   */
  private async scoreAndDiversifyCandidates(candidates: Song[], seed: Song): Promise<Song[]> {
    const recentPlays = await recommendationsStorage.getRecentPlays(20).catch(() => []);
    const recentIds = new Set(recentPlays.map((p) => p.trackId));
    const tasteProfile = await recommendationsStorage.getTasteProfile().catch(() => null);

    const seedFeatures = recommendationEngine.extractAcousticFeatures(seed);
    const seedLang = (seed.language || seedFeatures.language || 'hindi').toLowerCase();
    const seedArtist = seed.artist || '';

    const scored = candidates.map((song) => {
      const trackFeatures = recommendationEngine.extractAcousticFeatures(song);
      const acousticSim = recommendationEngine.computeAcousticSimilarity(seedFeatures, trackFeatures);
      const artistAffinity = recommendationEngine.computeArtistAffinity(seedArtist, song.artist);

      let score = acousticSim * 0.40 + artistAffinity * 0.30;

      // Language alignment
      const songLang = (song.language || trackFeatures.language || 'hindi').toLowerCase();
      if (songLang === seedLang) {
        score += 0.25;
      } else if (
        (seedLang === 'hindi' && songLang === 'punjabi') ||
        (seedLang === 'punjabi' && songLang === 'hindi')
      ) {
        score += 0.15;
      } else {
        score -= 0.30;
      }

      // User taste preference
      if (tasteProfile) {
        const artistWeight = tasteProfile.artistWeights[song.artist.toLowerCase()] || 0;
        const genreWeight = tasteProfile.genreWeights[(song.genre || 'pop').toLowerCase()] || 0;
        score += Math.min(0.25, artistWeight * 0.03 + genreWeight * 0.02);
      }

      // Penalty for recently played tracks
      const id = song.canonicalTrackId || song.id;
      if (recentIds.has(id)) {
        score *= 0.25;
      }

      return { song, score };
    });

    // Sort by score descending
    scored.sort((a, b) => b.score - a.score);

    // Apply Spotify Anti-Fatigue Diversity: Max 2 consecutive songs by same artist
    const diversified: Song[] = [];
    const pool = [...scored];
    let lastArtist = '';
    let consecutiveCount = 0;

    while (pool.length > 0 && diversified.length < 20) {
      let chosenIdx = -1;

      for (let i = 0; i < pool.length; i++) {
        const artist = pool[i].song.artist.toLowerCase();
        if (artist === lastArtist && consecutiveCount >= 2) {
          continue;
        }
        chosenIdx = i;
        break;
      }

      if (chosenIdx === -1) chosenIdx = 0;

      const [chosen] = pool.splice(chosenIdx, 1);
      diversified.push(chosen.song);

      const artist = chosen.song.artist.toLowerCase();
      if (artist === lastArtist) {
        consecutiveCount++;
      } else {
        lastArtist = artist;
        consecutiveCount = 1;
      }
    }

    return diversified;
  }

  /**
   * Cached artist track lookup (cached for 7 days).
   */
  private async getCachedArtistSongs(artist: string): Promise<Song[]> {
    const key = artist.toLowerCase().trim();
    const cached = this.artistSearchCache.get(key);
    if (cached && Date.now() < cached.expiresAt) {
      return cached.songs;
    }

    try {
      const songs = await youtubeDataService.searchTracks(`${artist} official video songs`, 12);
      this.artistSearchCache.set(key, { songs, expiresAt: Date.now() + 7 * 24 * 60 * 60 * 1000 });
      return songs;
    } catch (e) {
      return [];
    }
  }
}

export const songRadioService = new SongRadioService();
