import { Router, Request, Response } from 'express';
import { config } from '../config/env.js';

const router = Router();

const ALLOWED_ENDPOINTS = new Set(['search', 'videos', 'playlistItems', 'channels']);

const CACHE_TTLS_MS: Record<string, number> = {
  search: 60 * 60 * 1000, // 1 hour
  videos: 24 * 60 * 60 * 1000, // 24 hours
  playlistItems: 6 * 60 * 60 * 1000, // 6 hours
  channels: 24 * 60 * 60 * 1000, // 24 hours
};

const cache = new Map<string, { data: any; expiresAt: number }>();
const inFlight = new Map<string, Promise<any>>();
const scrapedVideoCache = new Map<
  string,
  { id: string; title: string; channelTitle: string; durationIso: string; expiresAt: number }
>();

function lengthTextToIso(lengthText: string): string {
  if (!lengthText) return 'PT0S';
  const parts = lengthText
    .trim()
    .split(':')
    .map((p) => parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n))) return 'PT0S';
  if (parts.length === 2) {
    return `PT${parts[0]}M${parts[1]}S`;
  }
  if (parts.length === 3) {
    return `PT${parts[0]}H${parts[1]}M${parts[2]}S`;
  }
  return 'PT0S';
}

function collectVideoRenderers(node: any, out: any[] = []): any[] {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) collectVideoRenderers(item, out);
    return out;
  }
  if (node.videoRenderer && node.videoRenderer.videoId) {
    out.push(node.videoRenderer);
    return out;
  }
  for (const val of Object.values(node)) {
    if (val && typeof val === 'object') {
      collectVideoRenderers(val, out);
    }
  }
  return out;
}

async function scrapeYouTubeSearch(query: string, maxResults: number): Promise<any> {
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}&sp=EgIQAQ%3D%3D`;
  const response = await fetch(url, {
    headers: {
      'User-Agent':
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });
  if (!response.ok) {
    throw new Error(`YouTube search page returned HTTP ${response.status}`);
  }
  const html = await response.text();
  const marker = 'var ytInitialData = ';
  const startIdx = html.indexOf(marker);
  if (startIdx === -1) {
    return { items: [] };
  }
  const jsonStart = startIdx + marker.length;
  const endIdx = html.indexOf(';</script>', jsonStart);
  if (endIdx === -1) {
    return { items: [] };
  }

  const initialData = JSON.parse(html.slice(jsonStart, endIdx));
  const renderers = collectVideoRenderers(initialData);
  const seen = new Set<string>();
  const items: any[] = [];
  const ttlMs = 24 * 60 * 60 * 1000;

  for (const vr of renderers) {
    const videoId = String(vr.videoId || '').trim();
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);

    const title =
      vr.title?.runs?.map((r: any) => r.text).join('') ||
      vr.title?.simpleText ||
      '';
    const channelTitle =
      vr.ownerText?.runs?.[0]?.text ||
      vr.longBylineText?.runs?.[0]?.text ||
      vr.shortBylineText?.runs?.[0]?.text ||
      '';
    const lengthText =
      vr.lengthText?.simpleText ||
      vr.lengthText?.runs?.[0]?.text ||
      '';
    const durationIso = lengthTextToIso(lengthText);

    // Skip livestreams or shorts without duration
    if (durationIso === 'PT0S') continue;

    scrapedVideoCache.set(videoId, {
      id: videoId,
      title,
      channelTitle,
      durationIso,
      expiresAt: Date.now() + ttlMs,
    });

    items.push({
      id: { videoId },
      snippet: { title, channelTitle },
    });

    if (items.length >= maxResults) break;
  }

  return { items };
}

async function getScrapedVideos(ids: string[]): Promise<any> {
  const items: any[] = [];
  for (const rawId of ids) {
    const videoId = rawId.trim();
    if (!videoId) continue;
    const cached = scrapedVideoCache.get(videoId);
    if (cached && cached.expiresAt > Date.now()) {
      items.push({
        id: videoId,
        snippet: {
          title: cached.title,
          channelTitle: cached.channelTitle,
        },
        contentDetails: {
          duration: cached.durationIso,
        },
        status: {
          embeddable: true,
          privacyStatus: 'public',
        },
      });
    }
  }
  return { items };
}

/**
 * GET /api/youtube/:endpoint
 * Proxies whitelisted YouTube Data API v3 requests with server-side YOUTUBE_API_KEY,
 * or falls back to keyless YouTube search scraping when YOUTUBE_API_KEY is not set.
 */
router.get('/:endpoint', async (req: Request, res: Response): Promise<void> => {
  const endpoint = String(req.params.endpoint || '').trim();

  if (!ALLOWED_ENDPOINTS.has(endpoint)) {
    res.status(403).json({ error: `YouTube endpoint '${endpoint}' is not allowed.` });
    return;
  }

  // Forward only safe query parameters (never accept client-supplied key override)
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(req.query)) {
    if (k.toLowerCase() === 'key') continue;
    if (typeof v === 'string' && v.trim() !== '') {
      params.set(k, v.trim());
    }
  }

  const cacheKey = `${endpoint}?${params.toString()}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    res.json(cached.data);
    return;
  }

  const apiKey = (config.youtubeApiKey || '').trim();
  if (!apiKey) {
    if (endpoint === 'search') {
      const q = params.get('q') || '';
      const maxResults = Math.min(Math.max(Number(params.get('maxResults') || 8), 1), 15);
      if (!q) {
        res.json({ items: [] });
        return;
      }
      try {
        const data = await scrapeYouTubeSearch(q, maxResults);
        cache.set(cacheKey, { data, expiresAt: Date.now() + CACHE_TTLS_MS.search });
        res.json(data);
      } catch (err: any) {
        res.status(502).json({ error: err.message || 'Keyless YouTube search failed.' });
      }
      return;
    }

    if (endpoint === 'videos') {
      const ids = (params.get('id') || '').split(',').filter(Boolean);
      const data = await getScrapedVideos(ids);
      res.json(data);
      return;
    }

    res.status(503).json({
      error: 'YouTube API key is not configured on the server. Set YOUTUBE_API_KEY in server/.env.',
      code: 'YOUTUBE_KEY_MISSING',
    });
    return;
  }

  if (inFlight.has(cacheKey)) {
    try {
      const data = await inFlight.get(cacheKey);
      res.json(data);
      return;
    } catch (err: any) {
      res.status(err.status || 502).json({ error: err.message || 'YouTube proxy request failed.' });
      return;
    }
  }

  params.set('key', apiKey);
  const targetUrl = `https://www.googleapis.com/youtube/v3/${endpoint}?${params.toString()}`;

  const promise = (async () => {
    const response = await fetch(targetUrl, {
      headers: { Accept: 'application/json' },
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error: any = new Error(data?.error?.message || `YouTube API returned HTTP ${response.status}`);
      error.status = response.status;
      throw error;
    }

    const ttl = CACHE_TTLS_MS[endpoint] || 3600000;
    cache.set(cacheKey, { data, expiresAt: Date.now() + ttl });
    return data;
  })();

  inFlight.set(cacheKey, promise);
  try {
    const data = await promise;
    res.json(data);
  } catch (err: any) {
    res.status(err.status || 502).json({ error: err.message || 'YouTube proxy request failed.' });
  } finally {
    inFlight.delete(cacheKey);
  }
});

export default router;
