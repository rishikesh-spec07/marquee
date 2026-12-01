import { Router, Request, Response } from 'express';
import { tmdbRateLimiter } from '../middleware/rateLimiter.js';
import { queryTmdb, isAllowedEndpoint } from '../services/tmdbProxyService.js';

export const tmdbRouter = Router();

// Apply rate limiter to all TMDB proxy endpoints
tmdbRouter.use(tmdbRateLimiter);

/**
 * Validate incoming query parameters
 */
function validateQueryParams(query: Record<string, any>): string | null {
  if (query.page !== undefined) {
    const pageNum = Number(query.page);
    if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > 500) {
      return 'Parameter "page" must be an integer between 1 and 500.';
    }
  }

  if (query.query !== undefined) {
    if (typeof query.query !== 'string' || query.query.length > 150) {
      return 'Parameter "query" must be a string up to 150 characters.';
    }
  }

  if (query.with_genres !== undefined) {
    if (typeof query.with_genres !== 'string' || !/^[\d,|]+$/.test(query.with_genres)) {
      return 'Parameter "with_genres" must contain only comma or pipe-separated integers.';
    }
  }

  if (query.with_original_language !== undefined) {
    if (typeof query.with_original_language !== 'string' || !/^[a-zA-Z,|]{2,10}$/.test(query.with_original_language)) {
      return 'Parameter "with_original_language" must be a valid ISO language code.';
    }
  }

  if (query.region !== undefined) {
    if (typeof query.region !== 'string' || !/^[a-zA-Z]{2}$/.test(query.region)) {
      return 'Parameter "region" must be a 2-letter ISO country code.';
    }
  }

  if (query.primary_release_year !== undefined) {
    if (!/^\d{4}$/.test(String(query.primary_release_year))) {
      return 'Parameter "primary_release_year" must be a 4-digit year.';
    }
  }

  if (query.first_air_date_year !== undefined) {
    if (!/^\d{4}$/.test(String(query.first_air_date_year))) {
      return 'Parameter "first_air_date_year" must be a 4-digit year.';
    }
  }

  if (query.append_to_response !== undefined) {
    const safeAppend = /^[a-zA-Z0-9_,]+$/;
    if (!safeAppend.test(String(query.append_to_response))) {
      return 'Parameter "append_to_response" contains invalid characters.';
    }
  }

  return null;
}

/**
 * Proxy wildcard handler for /api/tmdb/*
 */
tmdbRouter.get('/*', async (req: Request, res: Response) => {
  try {
    // Extract endpoint path after /api/tmdb/
    let subPath = req.params[0] || '';
    if (!subPath) {
      // Fallback url parsing
      const urlPart = req.url.split('?')[0].replace(/^\/+/, '');
      subPath = urlPart;
    }
    subPath = subPath.replace(/^\/+|\/+$/g, '');

    if (!subPath) {
      res.status(400).json({ error: 'Missing TMDB endpoint path.' });
      return;
    }

    if (!isAllowedEndpoint(subPath)) {
      res.status(403).json({
        error: `Endpoint '${subPath}' is not permitted by TMDB proxy security whitelist.`,
      });
      return;
    }

    const valError = validateQueryParams(req.query);
    if (valError) {
      res.status(400).json({ error: valError });
      return;
    }

    const data = await queryTmdb(subPath, req.query);
    res.json(data);
  } catch (err: any) {
    console.error('[TMDB Proxy Error]', err?.message);
    const status = err?.message?.includes('404') ? 404 : 500;
    res.status(status).json({
      error: err?.message || 'Failed to fetch data from TMDB.',
    });
  }
});

