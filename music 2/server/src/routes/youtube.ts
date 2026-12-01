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

/**
 * GET /api/youtube/:endpoint
 * Proxies whitelisted YouTube Data API v3 requests with server-side YOUTUBE_API_KEY.
 */
router.get('/:endpoint', async (req: Request, res: Response): Promise<void> => {
  const endpoint = String(req.params.endpoint || '').trim();

  if (!ALLOWED_ENDPOINTS.has(endpoint)) {
    res.status(403).json({ error: `YouTube endpoint '${endpoint}' is not allowed.` });
    return;
  }

  const apiKey = (config.youtubeApiKey || '').trim();
  if (!apiKey) {
    res.status(503).json({
      error: 'YouTube API key is not configured on the server. Set YOUTUBE_API_KEY in server/.env.',
      code: 'YOUTUBE_KEY_MISSING',
    });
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
