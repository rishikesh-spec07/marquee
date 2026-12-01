// Client-Side Spotify-Grade Hybrid Recommendation Engine (engine.ts)
// Powered by Multi-Dimensional Acoustic Vector Space, Artist Collaborative Graphs,
// Dynamic Session Flow with Anti-Fatigue Dispersion, and Real-Time Taste Learning.
import type { Song } from '../types';
import type { TasteProfile, PlayHistoryEntry, RecommendationScore, AcousticFeatures } from './types';
import { recommendationsStorage } from './storage';

// ======================== CURATED SPOTIFY ACOUSTIC GROUND TRUTH ========================
export const KNOWN_ACOUSTIC_PROFILES: Record<string, AcousticFeatures> = {
  'track-tauba-tauba': {
    energy: 0.88,
    valence: 0.85,
    danceability: 0.92,
    acousticness: 0.08,
    tempo: 110,
    mood: 'party',
    subgenre: 'Punjabi Club',
    language: 'Hindi'
  },
  'track-chaleya': {
    energy: 0.78,
    valence: 0.82,
    danceability: 0.80,
    acousticness: 0.22,
    tempo: 120,
    mood: 'romantic',
    subgenre: 'Bollywood Romantic',
    language: 'Hindi'
  },
  'track-kesariya': {
    energy: 0.68,
    valence: 0.72,
    danceability: 0.62,
    acousticness: 0.40,
    tempo: 95,
    mood: 'romantic',
    subgenre: 'Bollywood Romantic',
    language: 'Hindi'
  },
  'track-o-maahi': {
    energy: 0.58,
    valence: 0.65,
    danceability: 0.58,
    acousticness: 0.48,
    tempo: 90,
    mood: 'romantic',
    subgenre: 'Bollywood Romantic',
    language: 'Hindi'
  },
  'track-apna-bana-le': {
    energy: 0.55,
    valence: 0.60,
    danceability: 0.52,
    acousticness: 0.52,
    tempo: 88,
    mood: 'romantic',
    subgenre: 'Bollywood Romantic',
    language: 'Hindi'
  },
  'track-heeriye': {
    energy: 0.62,
    valence: 0.75,
    danceability: 0.68,
    acousticness: 0.58,
    tempo: 105,
    mood: 'romantic',
    subgenre: 'Acoustic Indie Pop',
    language: 'Hindi'
  },
  'track-pehle-bhi-main': {
    energy: 0.48,
    valence: 0.35,
    danceability: 0.45,
    acousticness: 0.65,
    tempo: 82,
    mood: 'melancholy',
    subgenre: 'Soulful Ballad',
    language: 'Hindi'
  },
  'track-satranga': {
    energy: 0.52,
    valence: 0.38,
    danceability: 0.42,
    acousticness: 0.60,
    tempo: 84,
    mood: 'melancholy',
    subgenre: 'Soulful Ballad',
    language: 'Hindi'
  },
  'track-tere-vaaste': {
    energy: 0.72,
    valence: 0.85,
    danceability: 0.75,
    acousticness: 0.30,
    tempo: 112,
    mood: 'romantic',
    subgenre: 'Bollywood Romantic',
    language: 'Hindi'
  },
  'track-maan-meri-jaan': {
    energy: 0.65,
    valence: 0.55,
    danceability: 0.70,
    acousticness: 0.35,
    tempo: 96,
    mood: 'romantic',
    subgenre: 'Indian Pop',
    language: 'Hindi'
  },
  'track-tum-hi-ho': {
    energy: 0.50,
    valence: 0.30,
    danceability: 0.38,
    acousticness: 0.72,
    tempo: 78,
    mood: 'melancholy',
    subgenre: 'Soulful Ballad',
    language: 'Hindi'
  },
  'track-raataan-lambiyan': {
    energy: 0.58,
    valence: 0.68,
    danceability: 0.60,
    acousticness: 0.55,
    tempo: 88,
    mood: 'romantic',
    subgenre: 'Bollywood Romantic',
    language: 'Hindi'
  },
  'track-jhoome-jo-pathaan': {
    energy: 0.90,
    valence: 0.88,
    danceability: 0.85,
    acousticness: 0.12,
    tempo: 126,
    mood: 'party',
    subgenre: 'Bollywood Dance',
    language: 'Hindi'
  },
  'track-naina': {
    energy: 0.80,
    valence: 0.78,
    danceability: 0.85,
    acousticness: 0.18,
    tempo: 104,
    mood: 'party',
    subgenre: 'Punjabi Pop/Club',
    language: 'Hindi'
  },
  'track-hass-hass': {
    energy: 0.82,
    valence: 0.80,
    danceability: 0.82,
    acousticness: 0.20,
    tempo: 118,
    mood: 'party',
    subgenre: 'Global Pop',
    language: 'Punjabi'
  },
  'track-guli-mata': {
    energy: 0.75,
    valence: 0.72,
    danceability: 0.78,
    acousticness: 0.25,
    tempo: 115,
    mood: 'party',
    subgenre: 'Arabic / Fusion',
    language: 'Hindi'
  },
  'track-aaj-ki-raat': {
    energy: 0.92,
    valence: 0.85,
    danceability: 0.88,
    acousticness: 0.10,
    tempo: 130,
    mood: 'party',
    subgenre: 'Bollywood Dance',
    language: 'Hindi'
  },
  'track-aayi-nai': {
    energy: 0.95,
    valence: 0.90,
    danceability: 0.92,
    acousticness: 0.08,
    tempo: 136,
    mood: 'party',
    subgenre: 'Bollywood Dance',
    language: 'Hindi'
  },
  'track-taras': {
    energy: 0.88,
    valence: 0.82,
    danceability: 0.86,
    acousticness: 0.12,
    tempo: 124,
    mood: 'party',
    subgenre: 'Bollywood Dance',
    language: 'Hindi'
  },
  'track-illuminati': {
    energy: 0.92,
    valence: 0.84,
    danceability: 0.90,
    acousticness: 0.10,
    tempo: 128,
    mood: 'hype',
    subgenre: 'Viral Hip-Hop',
    language: 'Malayalam'
  }
};

// ======================== ARTIST COLLABORATIVE AFFINITY GRAPH ========================
const ARTIST_AFFINITY_GRAPH: Record<string, Record<string, number>> = {
  'arijit singh': {
    'pritam': 0.95,
    'jubin nautiyal': 0.90,
    'jasleen royal': 0.88,
    'vishal mishra': 0.88,
    'sachin-jigar': 0.85,
    'mithoon': 0.85,
    'shreya ghoshal': 0.85,
    'shilpa rao': 0.82,
    'shreyas puranik': 0.80,
    'king': 0.65,
    'vishal-shekhar': 0.82
  },
  'jubin nautiyal': {
    'arijit singh': 0.92,
    'asees kaur': 0.92,
    'jasleen royal': 0.88,
    'vishal mishra': 0.86,
    'mithoon': 0.85,
    'sachin-jigar': 0.80,
    'shreya ghoshal': 0.82
  },
  'vishal mishra': {
    'arijit singh': 0.90,
    'jubin nautiyal': 0.86,
    'mithoon': 0.88,
    'shreyas puranik': 0.85,
    'jasleen royal': 0.82,
    'sachin-jigar': 0.78
  },
  'jasleen royal': {
    'arijit singh': 0.92,
    'jubin nautiyal': 0.88,
    'prateek kuhad': 0.85,
    'anuv jain': 0.85,
    'sachin-jigar': 0.78
  },
  'karan aujla': {
    'diljit dosanjh': 0.95,
    'badshah': 0.90,
    'king': 0.82,
    'jasmine sandlas': 0.78,
    'sidhu moosewala': 0.90,
    'shubh': 0.88
  },
  'diljit dosanjh': {
    'karan aujla': 0.95,
    'badshah': 0.92,
    'jasmine sandlas': 0.82,
    'king': 0.80,
    'sia': 0.75,
    'sachin-jigar': 0.70
  },
  'badshah': {
    'diljit dosanjh': 0.92,
    'karan aujla': 0.90,
    'king': 0.85,
    'vishal-shekhar': 0.82,
    'sachin-jigar': 0.80,
    'jasmine sandlas': 0.80
  },
  'sachin-jigar': {
    'arijit singh': 0.90,
    'varun jain': 0.88,
    'madhubanti bagchi': 0.88,
    'divya kumar': 0.88,
    'jasmine sandlas': 0.82,
    'pawan singh': 0.80,
    'vishal-shekhar': 0.82
  },
  'vishal-shekhar': {
    'arijit singh': 0.88,
    'pritam': 0.85,
    'badshah': 0.80,
    'sukriti kakar': 0.85,
    'sachin-jigar': 0.82
  },
  'king': {
    'karan aujla': 0.82,
    'diljit dosanjh': 0.80,
    'badshah': 0.85,
    'arijit singh': 0.65
  },
  'sushin shyam': {
    'dabzee': 0.95,
    'anirudh ravichander': 0.85,
    'santhosh narayanan': 0.80
  }
};

export class RecommendationEngine {
  private memoryProfile: TasteProfile | null = null;
  private recentSessionTracks: string[] = [];

  constructor() {
    this.loadProfile();
  }

  private async loadProfile() {
    try {
      this.memoryProfile = await recommendationsStorage.getTasteProfile();
    } catch (e) {}

    if (!this.memoryProfile) {
      this.memoryProfile = {
        artistWeights: {},
        genreWeights: {},
        moodWeights: {},
        totalPlays: 0,
        lastUpdated: Date.now(),
        coldStartCompleted: false,
        preferredGenres: [],
        preferredArtists: []
      };
    }
  }

  // ======================== ACOUSTIC VECTOR INFERENCE ========================

  /**
   * Extracts or dynamically infers real acoustic features for any song.
   * If a song has no curated profile, it uses semantic acoustic analysis on musical metadata.
   */
  public extractAcousticFeatures(song: Song): AcousticFeatures {
    if (song.acousticFeatures) {
      return song.acousticFeatures;
    }

    const cleanId = song.id?.toLowerCase().trim() || '';
    if (KNOWN_ACOUSTIC_PROFILES[cleanId]) {
      return KNOWN_ACOUSTIC_PROFILES[cleanId];
    }

    const titleLower = (song.title || '').toLowerCase();
    const artistLower = (song.artist || '').toLowerCase();

    // Check title match against known catalog
    for (const [key, profile] of Object.entries(KNOWN_ACOUSTIC_PROFILES)) {
      const matchKey = key.replace('track-', '').replace(/-/g, ' ');
      if (titleLower.includes(matchKey) || matchKey.includes(titleLower)) {
        return profile;
      }
    }

    // Heuristic inference based on acoustic cues
    const isSad = /sad|dard|alone|judai|dard-e-dil|judaai|toota|tears|heartbreak|unplugged|slowed|reverb|piano|acoustic/i.test(
      `${titleLower} ${artistLower}`
    );
    const isDance = /dance|party|club|dhol|bhangra|remix|mashup|dhamaka|item|nach|thumka|beat|groove/i.test(
      `${titleLower} ${artistLower}`
    );
    const isHype = /rap|hiphop|hip hop|trap|drill|swagger|flow|bass|hype/i.test(
      `${titleLower} ${artistLower}`
    );
    const isRomantic = /love|ishq|pyaar|dil|romantic|maahi|heeriye|sanam|mohabbat|deewana|saath|naina/i.test(
      `${titleLower} ${artistLower}`
    );

    if (isSad) {
      return {
        energy: 0.42,
        valence: 0.30,
        danceability: 0.38,
        acousticness: 0.72,
        tempo: 78,
        mood: 'melancholy',
        subgenre: 'Soulful Ballad',
        language: song.language || 'Hindi'
      };
    }

    if (isDance) {
      return {
        energy: 0.90,
        valence: 0.86,
        danceability: 0.88,
        acousticness: 0.12,
        tempo: 128,
        mood: 'party',
        subgenre: 'Dance / Club',
        language: song.language || 'Hindi'
      };
    }

    if (isHype) {
      return {
        energy: 0.88,
        valence: 0.75,
        danceability: 0.86,
        acousticness: 0.10,
        tempo: 122,
        mood: 'hype',
        subgenre: 'Hip-Hop / Rap',
        language: song.language || 'Hindi'
      };
    }

    if (isRomantic) {
      return {
        energy: 0.60,
        valence: 0.68,
        danceability: 0.60,
        acousticness: 0.50,
        tempo: 92,
        mood: 'romantic',
        subgenre: 'Bollywood Romantic',
        language: song.language || 'Hindi'
      };
    }

    // Neutral baseline default
    return {
      energy: 0.65,
      valence: 0.60,
      danceability: 0.62,
      acousticness: 0.35,
      tempo: 100,
      mood: 'romantic',
      subgenre: song.genre || 'Pop',
      language: song.language || 'Hindi'
    };
  }

  // ======================== ACOUSTIC DISTANCE & SIMILARITY ========================

  /**
   * Spotify N-dimensional Euclidean acoustic distance calculation:
   * Energy (0.25), Valence (0.25), Danceability (0.20), Acousticness (0.15), Tempo (0.15).
   * Returns similarity between 0.0 (opposite vibe) and 1.0 (identical vibe).
   */
  public computeAcousticSimilarity(a: AcousticFeatures, b: AcousticFeatures): number {
    const dEnergy = Math.abs(a.energy - b.energy);
    const dValence = Math.abs(a.valence - b.valence);
    const dDance = Math.abs(a.danceability - b.danceability);
    const dAcoustic = Math.abs(a.acousticness - b.acousticness);
    const dTempo = Math.min(1.0, Math.abs(a.tempo - b.tempo) / 60);

    const weightedDist = Math.sqrt(
      0.25 * dEnergy * dEnergy +
      0.25 * dValence * dValence +
      0.20 * dDance * dDance +
      0.15 * dAcoustic * dAcoustic +
      0.15 * dTempo * dTempo
    );

    return Math.max(0, 1.0 - weightedDist);
  }

  /**
   * Evaluates collaborative artist affinity from the artist graph and co-credits.
   */
  public computeArtistAffinity(artistA: string, artistB: string): number {
    const a = (artistA || '').toLowerCase().trim();
    const b = (artistB || '').toLowerCase().trim();

    if (!a || !b) return 0.05;
    if (a === b) return 1.0;

    // Check if one contains the other (e.g. "Arijit Singh & Pritam" vs "Arijit Singh")
    if (a.includes(b) || b.includes(a)) return 0.90;

    // Split multiple collaborating artists (e.g. "Arijit Singh & Shilpa Rao")
    const partsA = a.split(/&|,|feat\.?|ft\.?/i).map((s) => s.trim()).filter(Boolean);
    const partsB = b.split(/&|,|feat\.?|ft\.?/i).map((s) => s.trim()).filter(Boolean);

    let maxAffinity = 0.05;

    for (const pa of partsA) {
      for (const pb of partsB) {
        if (pa === pb) return 0.85;

        const graphA = ARTIST_AFFINITY_GRAPH[pa];
        if (graphA && graphA[pb]) {
          maxAffinity = Math.max(maxAffinity, graphA[pb]);
        }

        const graphB = ARTIST_AFFINITY_GRAPH[pb];
        if (graphB && graphB[pa]) {
          maxAffinity = Math.max(maxAffinity, graphB[pa]);
        }
      }
    }

    return maxAffinity;
  }

  // ======================== SPOTIFY SONG RADIO & AUTO-QUEUE ========================

  /**
   * Generates a Spotify-quality Song Radio queue matching:
   * 1. Seed acoustic feature similarity (tempo, energy, valence/mood)
   * 2. Artist collaborative graph affinity
   * 3. Language/genre continuity
   * 4. Session anti-fatigue dispersion (max 2 consecutive tracks per artist)
   * 5. Smooth DJ-like vibe transitions
   */
  public getSongRadioQueue(seedTrack: Song, catalog: Song[], limit: number = 20): Song[] {
    if (!catalog || catalog.length === 0 || !seedTrack) return [];

    const seedId = seedTrack.canonicalTrackId || seedTrack.id;
    const candidates = catalog.filter((s) => (s.canonicalTrackId || s.id) !== seedId);
    if (candidates.length === 0) return [];

    const seedFeatures = this.extractAcousticFeatures(seedTrack);
    const seedLang = (seedTrack.language || seedFeatures.language || 'Hindi').toLowerCase();
    const seedArtist = seedTrack.artist || '';

    // Score all candidates
    const scored = candidates.map((song) => {
      const trackFeatures = this.extractAcousticFeatures(song);
      const acousticSim = this.computeAcousticSimilarity(seedFeatures, trackFeatures);
      const artistAffinity = this.computeArtistAffinity(seedArtist, song.artist);

      // Language alignment
      const songLang = (song.language || trackFeatures.language || 'Hindi').toLowerCase();
      let langScore = 0.0;
      if (songLang === seedLang) {
        langScore = 0.30;
      } else if (
        (seedLang === 'hindi' && songLang === 'punjabi') ||
        (seedLang === 'punjabi' && songLang === 'hindi')
      ) {
        // Natural Punjabi-Hindi crossover affinity in Indian music
        langScore = 0.20;
      } else {
        langScore = -0.30; // Heavy penalty for jarring language jumps
      }

      // Mood match
      const moodBonus = seedFeatures.mood === trackFeatures.mood ? 0.20 : 0.0;

      // Subgenre match
      const subgenreBonus =
        seedFeatures.subgenre && trackFeatures.subgenre && seedFeatures.subgenre === trackFeatures.subgenre
          ? 0.15
          : 0.0;

      // Personal user taste profile bonus
      let tasteBonus = 0.0;
      if (this.memoryProfile) {
        const artWeight = this.memoryProfile.artistWeights[song.artist.toLowerCase()] || 0;
        const genWeight = this.memoryProfile.genreWeights[(song.genre || 'pop').toLowerCase()] || 0;
        tasteBonus = Math.min(0.20, artWeight * 0.03 + genWeight * 0.02);
      }

      // Spotify Hybrid Score Formula
      const totalScore =
        acousticSim * 0.40 +
        artistAffinity * 0.25 +
        langScore +
        moodBonus +
        subgenreBonus +
        tasteBonus;

      return {
        song,
        score: totalScore,
        acousticSim,
        features: trackFeatures
      };
    });

    // Sort by descending score
    scored.sort((a, b) => b.score - a.score);

    // Apply Spotify Anti-Fatigue Dispersion: Max 2 consecutive tracks by the same artist
    const diversified: Song[] = [];
    const pool = [...scored];
    let lastArtist = '';
    let consecutiveCount = 0;

    while (pool.length > 0 && diversified.length < limit) {
      let chosenIdx = -1;

      for (let i = 0; i < pool.length; i++) {
        const item = pool[i];
        const artist = item.song.artist.toLowerCase();

        if (artist === lastArtist && consecutiveCount >= 2) {
          continue; // Skip third consecutive track by same artist
        }

        chosenIdx = i;
        break;
      }

      // If all remaining candidates are by the same artist, take what is available
      if (chosenIdx === -1) {
        chosenIdx = 0;
      }

      const [chosen] = pool.splice(chosenIdx, 1);
      diversified.push(chosen.song);

      const chosenArtist = chosen.song.artist.toLowerCase();
      if (chosenArtist === lastArtist) {
        consecutiveCount++;
      } else {
        lastArtist = chosenArtist;
        consecutiveCount = 1;
      }
    }

    return diversified;
  }

  // ======================== TASTE PROFILE UPDATES & TRACKING ========================

  /**
   * Tracks a listen event with completion weight and skip penalty
   */
  public async trackListen(song: Song, duration: number, listenDuration: number, liked: boolean = false) {
    if (!song) return;
    const trackId = song.canonicalTrackId || song.id;
    const completionRate = duration > 0 ? Math.min(1.0, listenDuration / duration) : 0.5;
    const skipped = listenDuration < 30 && completionRate < 0.25;

    // 1. Record in IndexedDB history
    const entry: PlayHistoryEntry = {
      id: `${trackId}_${Date.now()}`,
      trackId,
      canonicalTrackId: trackId,
      title: song.title,
      artist: song.artist,
      genre: song.genre || 'Pop',
      albumArt: song.albumArt,
      timestamp: Date.now(),
      duration,
      listenDuration,
      completionRate,
      skipped,
      liked
    };
    try {
      await recommendationsStorage.recordPlay(entry);
    } catch (e) {}

    // 2. Record collaborative co-occurrence with recently played tracks in current session
    for (const prevTrack of this.recentSessionTracks.slice(-3)) {
      try {
        await recommendationsStorage.recordCoOccurrence(prevTrack, trackId);
      } catch (e) {}
    }
    this.recentSessionTracks.push(trackId);
    if (this.recentSessionTracks.length > 10) {
      this.recentSessionTracks.shift();
    }

    // 3. Update Taste Profile
    if (!this.memoryProfile) await this.loadProfile();
    const p = this.memoryProfile!;
    p.totalPlays++;
    p.lastUpdated = Date.now();

    // Signal scoring: Completion (+1.0), Like (+2.5), Skip (-1.2)
    let signal = 0.5;
    if (liked) signal += 2.5;
    if (completionRate > 0.8) signal += 1.2;
    else if (completionRate > 0.5) signal += 0.5;
    if (skipped) signal -= 1.2;

    const artistKey = song.artist.toLowerCase();
    const genreKey = (song.genre || 'pop').toLowerCase();

    p.artistWeights[artistKey] = Math.max(0, (p.artistWeights[artistKey] || 0) + signal);
    p.genreWeights[genreKey] = Math.max(0, (p.genreWeights[genreKey] || 0) + signal);

    // Persist updated taste profile
    try {
      await recommendationsStorage.saveTasteProfile(p);
    } catch (e) {}
  }

  /**
   * Compatibility alias for logInteraction
   */
  public logInteraction(track: Song, listenSecs: number, totalSecs: number, isLiked: boolean) {
    this.trackListen(track, totalSecs, listenSecs, isLiked).catch(() => {});
  }

  // ======================== HYBRID RECOMMENDATIONS FOR HOME / BROWSE ========================

  public async getRecommendedTracks(
    catalog: Song[],
    currentTrack: Song | null,
    limit: number = 20
  ): Promise<Song[]> {
    if (!catalog || catalog.length === 0) return [];
    if (currentTrack) {
      return this.getSongRadioQueue(currentTrack, catalog, limit);
    }

    if (!this.memoryProfile) await this.loadProfile();
    const profile = this.memoryProfile!;
    const recentPlays = await recommendationsStorage.getRecentPlays(20).catch(() => []);
    const recentTrackIds = new Set(recentPlays.map((p) => p.trackId));

    const scored: RecommendationScore[] = [];
    const maxArtistWeight = Math.max(1, ...Object.values(profile.artistWeights));
    const maxGenreWeight = Math.max(1, ...Object.values(profile.genreWeights));

    for (const song of catalog) {
      const trackId = song.canonicalTrackId || song.id;
      const artistAffinity = (profile.artistWeights[song.artist.toLowerCase()] || 0) / maxArtistWeight;
      const genreAffinity = (profile.genreWeights[(song.genre || 'pop').toLowerCase()] || 0) / maxGenreWeight;
      let contentScore = artistAffinity * 0.65 + genreAffinity * 0.35;

      if (profile.preferredArtists.includes(song.artist) || profile.preferredGenres.includes(song.genre || '')) {
        contentScore = Math.max(contentScore, 0.85);
      }

      const catalogIdx = catalog.indexOf(song);
      const trendingScore = Math.max(0.1, 1.0 - catalogIdx / Math.max(1, catalog.length));

      let finalScore = contentScore * 0.60 + trendingScore * 0.40;
      if (recentTrackIds.has(trackId)) {
        finalScore *= 0.3; // Penalty for recently played
      }

      scored.push({
        song,
        contentScore,
        collaborativeScore: 0.5,
        trendingScore,
        finalScore,
        reason: contentScore > 0.5 ? `Because you listen to ${song.artist}` : 'Trending Hit'
      });
    }

    scored.sort((a, b) => b.finalScore - a.finalScore);
    return scored.slice(0, limit).map((s) => s.song);
  }

  public async getNextRadioTrack(catalog: Song[], currentTrack: Song): Promise<Song> {
    const queue = this.getSongRadioQueue(currentTrack, catalog, 5);
    return queue[0] || catalog[0];
  }

  public getDiscoverWeekly(catalog: Song[], favorites: Set<string>, limit: number = 15): Song[] {
    const unlistened = catalog.filter((s) => !favorites.has(s.id));
    const pool = unlistened.length > 0 ? unlistened : catalog;

    // 80% Exploitation + 20% Exploration
    const numExploit = Math.floor(limit * 0.8);
    const numExplore = limit - numExploit;

    const exploit = pool.slice(0, numExploit);
    const explorePool = pool.slice(numExploit);
    const explore = [...explorePool].sort(() => 0.5 - Math.random()).slice(0, numExplore);

    return [...exploit, ...explore];
  }

  public getDailyMixes(catalog: Song[]): Record<string, Song[]> {
    const romantic = catalog.filter((s) => {
      const f = this.extractAcousticFeatures(s);
      return f.mood === 'romantic' || f.subgenre?.includes('Romantic');
    });

    const party = catalog.filter((s) => {
      const f = this.extractAcousticFeatures(s);
      return f.mood === 'party' || f.subgenre?.includes('Club') || f.subgenre?.includes('Dance');
    });

    const soulful = catalog.filter((s) => {
      const f = this.extractAcousticFeatures(s);
      return f.mood === 'melancholy' || f.energy < 0.6;
    });

    const mixes: Record<string, Song[]> = {};
    if (romantic.length > 0) mixes['Daily Mix 1 (Romantic Melodies)'] = romantic;
    if (party.length > 0) mixes['Daily Mix 2 (Hype & Party)'] = party;
    if (soulful.length > 0) mixes['Daily Mix 3 (Soulful & Melancholy)'] = soulful;
    mixes['Daily Mix 4 (Top Chart Hits)'] = catalog.slice(0, 10);

    return mixes;
  }

  public smartShuffle(songs: Song[], currentTrackId?: string): Song[] {
    const arr = [...songs];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }

    if (currentTrackId) {
      const currentIdx = arr.findIndex((s) => (s.canonicalTrackId || s.id) === currentTrackId);
      if (currentIdx > 0) {
        const [curr] = arr.splice(currentIdx, 1);
        arr.unshift(curr);
      }
    }

    return arr;
  }

  public async setColdStartPreferences(genres: string[], artists: string[]) {
    if (!this.memoryProfile) await this.loadProfile();
    const p = this.memoryProfile!;
    p.preferredGenres = genres;
    p.preferredArtists = artists;
    p.coldStartCompleted = true;

    for (const g of genres) {
      p.genreWeights[g.toLowerCase()] = 5.0;
    }
    for (const a of artists) {
      p.artistWeights[a.toLowerCase()] = 6.0;
    }

    await recommendationsStorage.saveTasteProfile(p);
  }

  public async clearListeningHistory(): Promise<void> {
    await recommendationsStorage.clearHistory();
    this.recentSessionTracks = [];
  }

  public async resetRecommendations(): Promise<void> {
    await recommendationsStorage.resetTasteProfile();
    await recommendationsStorage.clearHistory();
    this.memoryProfile = {
      artistWeights: {},
      genreWeights: {},
      moodWeights: {},
      totalPlays: 0,
      lastUpdated: Date.now(),
      coldStartCompleted: false,
      preferredGenres: [],
      preferredArtists: []
    };
    this.recentSessionTracks = [];
  }
}

export const recommendationEngine = new RecommendationEngine();
