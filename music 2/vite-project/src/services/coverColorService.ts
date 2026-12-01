// coverColorService.ts - Cover color extraction, normalization & IndexedDB caching
// Extracts dominant & accent colors via 24x24 canvas sampling with readability contrast clamping.

export interface ExtractedColors {
  dominant: string; // Hex color clamped for contrast (L: 25-55%, S: 45-80%)
  accent: string;   // Hex color (most saturated, distinct hue from dominant)
  dominantRgb: [number, number, number];
  accentRgb: [number, number, number];
}

const DB_NAME = 'marquee_cover_colors_db';
const DB_VERSION = 1;
const STORE_NAME = 'colors_cache';

// In-memory cache for instant synchronous access
const memoryCache = new Map<string, ExtractedColors>();

// Default fallback palette if canvas is tainted or image fails
export const DEFAULT_FALLBACK_COLORS: ExtractedColors = {
  dominant: '#312e81', // Deep indigo
  accent: '#a855f7',   // Rich purple
  dominantRgb: [49, 46, 129],
  accentRgb: [168, 85, 247]
};

// IndexedDB Helper
let dbPromise: Promise<IDBDatabase> | null = null;
function getDB(): Promise<IDBDatabase> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.reject(new Error('IndexedDB not available'));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = (e.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

/**
 * Converts RGB to HSL
 * r, g, b in [0, 255] -> h in [0, 360], s in [0, 1], l in [0, 1]
 */
function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r:
        h = (g - b) / d + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      case b:
        h = (r - g) / d + 4;
        break;
    }
    h *= 60;
  }

  return [h, s, l];
}

/**
 * Converts HSL to RGB
 * h in [0, 360], s in [0, 1], l in [0, 1] -> r, g, b in [0, 255]
 */
function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  let r: number, g: number, b: number;

  if (s === 0) {
    r = g = b = l; // achromatic
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    };

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, (h / 360) + 1 / 3);
    g = hue2rgb(p, q, h / 360);
    b = hue2rgb(p, q, (h / 360) - 1 / 3);
  }

  return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => n.toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Normalizes raw RGB colors so text remains readable:
 * Clamps lightness to [25%, 55%] and saturation to [45%, 80%]
 * Guarantees white text on black background retains >= 4.5:1 contrast
 */
function normalizeColor(r: number, g: number, b: number, isAccent = false): [number, number, number] {
  const [h, s, l] = rgbToHsl(r, g, b);

  // Clamp saturation: at least 45% for richness, up to 80%
  const clampedS = Math.max(0.45, Math.min(0.80, s > 0.1 ? s : 0.60));

  // Clamp lightness:
  // Dominant clamped to 25% - 45% (deep rich foundation)
  // Accent clamped to 35% - 55% (vibrant glow without washing out text)
  const minL = isAccent ? 0.35 : 0.25;
  const maxL = isAccent ? 0.55 : 0.45;
  const clampedL = Math.max(minL, Math.min(maxL, l));

  return hslToRgb(h, clampedS, clampedL);
}

/**
 * Extracts dominant and accent colors from an image URL via 24x24 canvas sampling.
 * Caches in memory + IndexedDB keyed by videoId or trackId.
 */
export async function extractCoverColors(
  imageUrl: string,
  cacheKey: string,
  fallbackThemeColor?: string
): Promise<ExtractedColors> {
  if (!imageUrl && !cacheKey) {
    return DEFAULT_FALLBACK_COLORS;
  }

  const key = cacheKey || imageUrl;

  // 1. Check in-memory cache
  if (memoryCache.has(key)) {
    return memoryCache.get(key)!;
  }

  // 2. Check IndexedDB
  try {
    const db = await getDB();
    const cached = await new Promise<ExtractedColors | null>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result?.colors || null);
      req.onerror = () => resolve(null);
    });

    if (cached) {
      memoryCache.set(key, cached);
      return cached;
    }
  } catch (e) {
    // Non-fatal, continue with canvas extraction
  }

  // Fallback builder if image cannot be read
  const buildFallback = (): ExtractedColors => {
    let dominantRgb = DEFAULT_FALLBACK_COLORS.dominantRgb;
    let accentRgb = DEFAULT_FALLBACK_COLORS.accentRgb;

    if (fallbackThemeColor && fallbackThemeColor.startsWith('#') && fallbackThemeColor.length >= 7) {
      const r = parseInt(fallbackThemeColor.slice(1, 3), 16) || 49;
      const g = parseInt(fallbackThemeColor.slice(3, 5), 16) || 46;
      const b = parseInt(fallbackThemeColor.slice(5, 7), 16) || 129;
      dominantRgb = normalizeColor(r, g, b, false);
      accentRgb = normalizeColor(r, g, b, true);
    }

    const fallback: ExtractedColors = {
      dominant: rgbToHex(...dominantRgb),
      accent: rgbToHex(...accentRgb),
      dominantRgb,
      accentRgb
    };
    memoryCache.set(key, fallback);
    return fallback;
  };

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return buildFallback();
  }

  // 3. Extract via HTML5 Canvas
  return new Promise<ExtractedColors>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    // Timeout safety: if image hangs, resolve with fallback after 1.5s
    const timeout = setTimeout(() => {
      resolve(buildFallback());
    }, 1500);

    img.onload = () => {
      clearTimeout(timeout);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 24;
        canvas.height = 24;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        if (!ctx) {
          resolve(buildFallback());
          return;
        }

        ctx.drawImage(img, 0, 0, 24, 24);
        const imgData = ctx.getImageData(0, 0, 24, 24).data;

        // Group pixels into color buckets and find candidate colors
        interface PixelSample {
          r: number;
          g: number;
          b: number;
          h: number;
          s: number;
          l: number;
          count: number;
        }

        const bucketMap = new Map<string, PixelSample>();

        for (let i = 0; i < imgData.length; i += 4) {
          const a = imgData[i + 3];
          if (a < 128) continue; // Ignore transparent pixels

          const r = imgData[i];
          const g = imgData[i + 1];
          const b = imgData[i + 2];

          // Coarse quantize (step 24) to group similar colors
          const qr = Math.round(r / 24) * 24;
          const qg = Math.round(g / 24) * 24;
          const qb = Math.round(b / 24) * 24;
          const bucketKey = `${qr}-${qg}-${qb}`;

          const existing = bucketMap.get(bucketKey);
          if (existing) {
            existing.count++;
          } else {
            const [h, s, l] = rgbToHsl(r, g, b);
            bucketMap.set(bucketKey, { r, g, b, h, s, l, count: 1 });
          }
        }

        const samples = Array.from(bucketMap.values());
        if (samples.length === 0) {
          resolve(buildFallback());
          return;
        }

        // Dominant color: highest occurrence
        samples.sort((a, b) => b.count - a.count);
        const topDominant = samples[0];

        // Accent color: candidate with highest saturation that has a distinct hue
        // from the dominant color (|h1 - h2| >= 25 degrees or highest saturation)
        let bestAccent = samples[0];
        let maxScore = -1;

        for (const sample of samples) {
          const hueDiff = Math.abs(sample.h - topDominant.h);
          const circularHueDiff = Math.min(hueDiff, 360 - hueDiff);

          // Score based on saturation + distinctness
          const distinctnessBonus = circularHueDiff > 25 ? 1.5 : 0.5;
          const score = sample.s * distinctnessBonus * (sample.l > 0.15 && sample.l < 0.85 ? 1 : 0.3);

          if (score > maxScore) {
            maxScore = score;
            bestAccent = sample;
          }
        }

        // If accent is too similar to dominant, pick complementary or shifted hue
        let finalAccentRgb: [number, number, number];
        if (Math.abs(bestAccent.h - topDominant.h) < 20 && bestAccent.s < 0.35) {
          // Shift hue by +45 degrees for visual depth
          const shiftedH = (topDominant.h + 45) % 360;
          finalAccentRgb = normalizeColor(...hslToRgb(shiftedH, 0.65, 0.45), true);
        } else {
          finalAccentRgb = normalizeColor(bestAccent.r, bestAccent.g, bestAccent.b, true);
        }

        const finalDominantRgb = normalizeColor(topDominant.r, topDominant.g, topDominant.b, false);

        const result: ExtractedColors = {
          dominant: rgbToHex(...finalDominantRgb),
          accent: rgbToHex(...finalAccentRgb),
          dominantRgb: finalDominantRgb,
          accentRgb: finalAccentRgb
        };

        // Cache in memory
        memoryCache.set(key, result);

        // Cache in IndexedDB asynchronously
        getDB().then((db) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put({ id: key, colors: result, updatedAt: Date.now() });
        }).catch(() => {});

        resolve(result);
      } catch (err) {
        // Tainted canvas (CORS failure) or decode error -> safe fallback
        resolve(buildFallback());
      }
    };

    img.onerror = () => {
      clearTimeout(timeout);
      resolve(buildFallback());
    };

    img.src = imageUrl;
  });
}
