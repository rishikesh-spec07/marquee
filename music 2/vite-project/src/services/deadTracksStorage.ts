// deadTracksStorage.ts - IndexedDB 7-day cache for unplayable / restricted YouTube tracks
import type { Song } from '../types';

const DB_NAME = 'marquee_dead_tracks_db';
const DB_VERSION = 1;
const STORE_NAME = 'dead_tracks';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

interface DeadTrackRecord {
  videoId: string;
  failedAt: number;
  expiresAt: number;
  reason?: string;
}

class DeadTracksStorage {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private memoryCache: Set<string> = new Set();
  private initialized = false;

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
            db.createObjectStore(STORE_NAME, { keyPath: 'videoId' });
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
      const records = await new Promise<DeadTrackRecord[]>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });

      const now = Date.now();
      const expired: string[] = [];

      for (const rec of records) {
        if (rec.expiresAt > now) {
          this.memoryCache.add(rec.videoId);
        } else {
          expired.push(rec.videoId);
        }
      }

      this.initialized = true;

      // Clean up expired entries in the background
      if (expired.length > 0) {
        const cleanTx = db.transaction(STORE_NAME, 'readwrite');
        const cleanStore = cleanTx.objectStore(STORE_NAME);
        expired.forEach((id) => cleanStore.delete(id));
      }
    } catch (e) {
      // Fallback: still usable in-memory
      this.initialized = true;
    }
  }

  public isDead(videoId: string): boolean {
    if (!videoId) return false;
    const cleanId = videoId.replace('youtube:', '').trim();
    return this.memoryCache.has(cleanId);
  }

  public async markDead(videoId: string, reason?: string): Promise<void> {
    if (!videoId) return;
    const cleanId = videoId.replace('youtube:', '').trim();
    this.memoryCache.add(cleanId);

    try {
      const db = await this.getDB();
      const now = Date.now();
      const record: DeadTrackRecord = {
        videoId: cleanId,
        failedAt: now,
        expiresAt: now + SEVEN_DAYS_MS,
        reason
      };

      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);
    } catch (e) {
      console.warn('[DeadTracksStorage] Error saving dead track:', e);
    }
  }

  public filterDeadSongs(songs: Song[]): Song[] {
    return songs.filter((s) => {
      const id = s.providerTrackId || s.canonicalTrackId?.replace('youtube:', '') || s.id.replace('youtube:', '');
      return !this.isDead(id);
    });
  }

  public getDeadCount(): number {
    return this.memoryCache.size;
  }
}

export const deadTracksStorage = new DeadTracksStorage();
if (typeof window !== 'undefined') {
  deadTracksStorage.init().catch(() => {});
}
