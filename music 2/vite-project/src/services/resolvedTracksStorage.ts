// resolvedTracksStorage.ts - Permanent IndexedDB and memory cache for resolved track video IDs
import type { Song } from '../types';
import { api } from './apiClient';

const DB_NAME = 'marquee_resolved_tracks_db';
const DB_VERSION = 1;
const STORE_NAME = 'resolved_tracks';
const LOCAL_STORAGE_KEY = 'marquee_resolved_tracks_cache_v1';

export interface ResolvedTrackRecord {
  trackKey: string;
  videoId: string | null;
  isUnavailable: boolean;
  videoTitle?: string;
  channelTitle?: string;
  duration?: number;
  resolvedAt: number;
}

// Pre-seeded verified tracks from audit & catalog
const PRE_SEEDED_VERIFIED: Record<string, string> = {
  'kesariya': 'BddP6PYo2gs',
  'apna bana le': 'ElZfdU54Cp8',
  'heeriye': 'RLzC55ai0eo',
  'satranga': 'HrnrqYxYrbk',
  'tum hi ho': 'Umqb9KENgmk',
  'raataan lambiyan': 'gvyUuxdRdR4',
  'jhoome jo pathaan': 'YxWlaYCA8MU',
  'illuminati': 'tOM-nWPcR4U',
  'tauba tauba': 'uTuchIYZdbM',
  'tere vaaste': 'X7WXHhokylc',
  'naina': '3u6lLWGjFLY',
  'pehle bhi main': 'iAIBF2ngbWY',
  'maan meri jaan': '3RAoczaBVP8',
  'aayi nai': '0nrvPVnTWlc',
  'taras': 'SNcmsQTZUKw'
};

const PRE_SEEDED_UNAVAILABLE = new Set([
  'chaleya',
  'o maahi',
  'hass hass',
  'guli mata',
  'aaj ki raat'
]);

export function getTrackKey(song: Partial<Song> | string): string {
  if (typeof song === 'string') return song.toLowerCase().trim();
  if (!song) return '';
  const title = (song.title || '').toLowerCase().replace(/[^a-z0-9]/gi, ' ').replace(/\s+/g, ' ').trim();
  const artist = (song.artist || '').toLowerCase().replace(/[^a-z0-9]/gi, ' ').replace(/\s+/g, ' ').trim();
  return `${title}::${artist}`;
}

export function getTrackCleanTitle(song: Partial<Song> | string): string {
  if (typeof song === 'string') return song.toLowerCase().trim();
  return (song.title || '').toLowerCase().replace(/[^a-z0-9]/gi, ' ').replace(/\s+/g, ' ').trim();
}

class ResolvedTracksStorage {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private memoryCache: Map<string, ResolvedTrackRecord> = new Map();
  private initialized = false;

  constructor() {
    this.loadFromLocalStorage();
  }

  private loadFromLocalStorage(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {
            parsed.forEach((rec: ResolvedTrackRecord) => {
              if (rec?.trackKey) {
                this.memoryCache.set(rec.trackKey, rec);
              }
            });
          }
        }
      }
    } catch (e) {}

    // Also populate pre-seeded verified
    for (const [titleKey, vid] of Object.entries(PRE_SEEDED_VERIFIED)) {
      if (!this.memoryCache.has(titleKey)) {
        this.memoryCache.set(titleKey, {
          trackKey: titleKey,
          videoId: vid,
          isUnavailable: false,
          resolvedAt: Date.now()
        });
      }
    }
  }

  private saveToLocalStorage(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const arr = Array.from(this.memoryCache.values());
        localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(arr));
      }
    } catch (e) {}
  }

  private getDB(): Promise<IDBDatabase> {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return Promise.reject(new Error('IndexedDB not supported'));
    }

    if (!this.dbPromise) {
      this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (e) => {
          const db = (e.target as IDBOpenDBRequest).result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'trackKey' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }

    return this.dbPromise;
  }

  public async init(): Promise<void> {
    if (this.initialized || typeof window === 'undefined') return;
    try {
      const db = await this.getDB();
      const records = await new Promise<ResolvedTrackRecord[]>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });

      for (const rec of records) {
        if (rec && rec.trackKey) {
          this.memoryCache.set(rec.trackKey, rec);
        }
      }
      this.saveToLocalStorage();
      this.initialized = true;
    } catch (err) {
      this.initialized = true;
    }
  }

  public get(song: Partial<Song> | string): ResolvedTrackRecord | null {
    const fullKey = getTrackKey(song);
    const titleKey = getTrackCleanTitle(song);

    const match = this.memoryCache.get(fullKey) || this.memoryCache.get(titleKey);
    if (match) return match;

    // Check pre-seeded unavailable
    if (PRE_SEEDED_UNAVAILABLE.has(titleKey)) {
      const rec: ResolvedTrackRecord = {
        trackKey: titleKey,
        videoId: null,
        isUnavailable: true,
        resolvedAt: Date.now()
      };
      this.memoryCache.set(titleKey, rec);
      return rec;
    }

    // Check pre-seeded verified
    if (PRE_SEEDED_VERIFIED[titleKey]) {
      const rec: ResolvedTrackRecord = {
        trackKey: titleKey,
        videoId: PRE_SEEDED_VERIFIED[titleKey],
        isUnavailable: false,
        resolvedAt: Date.now()
      };
      this.memoryCache.set(titleKey, rec);
      return rec;
    }

    return null;
  }

  public isMarkedUnavailable(song: Partial<Song> | string): boolean {
    const rec = this.get(song);
    return Boolean(rec?.isUnavailable);
  }

  public async setResolved(song: Song, videoId: string, details?: { videoTitle?: string; channelTitle?: string; duration?: number }): Promise<void> {
    const fullKey = getTrackKey(song);
    const titleKey = getTrackCleanTitle(song);

    const record: ResolvedTrackRecord = {
      trackKey: fullKey,
      videoId,
      isUnavailable: false,
      videoTitle: details?.videoTitle,
      channelTitle: details?.channelTitle,
      duration: details?.duration,
      resolvedAt: Date.now()
    };

    this.memoryCache.set(fullKey, record);
    this.memoryCache.set(titleKey, record);
    this.saveToLocalStorage();

    // Persist to IndexedDB
    try {
      const db = await this.getDB();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      store.put({ ...record, trackKey: titleKey });
    } catch (e) {}

    // Persist permanently in server tracks table
    try {
      api.tracks.sync({
        video_id: videoId,
        title: song.title,
        artist: song.artist,
        album: song.album || null,
        thumbnail_url: song.albumArt || null,
        duration_seconds: details?.duration || song.duration || null,
        is_embeddable: 1
      }).catch(() => {});
    } catch (e) {}
  }

  public async setUnavailable(song: Song): Promise<void> {
    const fullKey = getTrackKey(song);
    const titleKey = getTrackCleanTitle(song);

    const record: ResolvedTrackRecord = {
      trackKey: fullKey,
      videoId: null,
      isUnavailable: true,
      resolvedAt: Date.now()
    };

    this.memoryCache.set(fullKey, record);
    this.memoryCache.set(titleKey, record);
    this.saveToLocalStorage();

    try {
      const db = await this.getDB();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
      store.put({ ...record, trackKey: titleKey });
    } catch (e) {}
  }
}

export const resolvedTracksStorage = new ResolvedTracksStorage();
