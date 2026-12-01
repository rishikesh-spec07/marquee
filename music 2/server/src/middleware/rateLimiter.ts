import { Request, Response, NextFunction } from 'express';

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const loginAttempts = new Map<string, AttemptRecord>();

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5;

// Periodically clean up expired entries
setInterval(() => {
  const now = Date.now();
  for (const [key, record] of loginAttempts.entries()) {
    if (now > record.resetAt) {
      loginAttempts.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

/**
 * Rate limit login attempts: 5 attempts per 15 minutes per IP and email.
 */
export function loginRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const emailOrUser = String(req.body?.email || req.body?.emailOrUsername || '').trim().toLowerCase();

  const ipKey = `ip:${ip}`;
  const accountKey = emailOrUser ? `acc:${emailOrUser}` : null;

  const now = Date.now();

  // Check IP record
  const ipRecord = loginAttempts.get(ipKey);
  if (ipRecord && now < ipRecord.resetAt && ipRecord.count >= MAX_ATTEMPTS) {
    const retryAfter = Math.ceil((ipRecord.resetAt - now) / 1000);
    res.set('Retry-After', String(retryAfter));
    res.status(429).json({
      error: 'Too many login attempts. Please try again after 15 minutes.',
      retryAfterSeconds: retryAfter,
    });
    return;
  }

  // Check Account record
  if (accountKey) {
    const accRecord = loginAttempts.get(accountKey);
    if (accRecord && now < accRecord.resetAt && accRecord.count >= MAX_ATTEMPTS) {
      const retryAfter = Math.ceil((accRecord.resetAt - now) / 1000);
      res.set('Retry-After', String(retryAfter));
      res.status(429).json({
        error: 'Too many login attempts for this account. Please try again after 15 minutes.',
        retryAfterSeconds: retryAfter,
      });
      return;
    }
  }

  // Record failure helper function attached to response
  const originalJson = res.json.bind(res);
  res.json = (body: any) => {
    // If response status is 401 (failed login attempt), increment count
    if (res.statusCode === 401) {
      recordFailure(ipKey, now);
      if (accountKey) recordFailure(accountKey, now);
    } else if (res.statusCode === 200) {
      // Successful login resets count
      loginAttempts.delete(ipKey);
      if (accountKey) loginAttempts.delete(accountKey);
    }
    return originalJson(body);
  };

  next();
}

const tmdbIpRequests = new Map<string, { count: number; resetAt: number }>();
const TMDB_WINDOW_MS = 60 * 1000;
const TMDB_MAX_PER_MINUTE = 120;

export function tmdbRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  let record = tmdbIpRequests.get(ip);

  if (!record || now > record.resetAt) {
    record = { count: 1, resetAt: now + TMDB_WINDOW_MS };
    tmdbIpRequests.set(ip, record);
    return next();
  }

  record.count += 1;
  if (record.count > TMDB_MAX_PER_MINUTE) {
    const retryAfter = Math.ceil((record.resetAt - now) / 1000);
    res.set('Retry-After', String(retryAfter));
    res.status(429).json({
      error: 'TMDB rate limit exceeded. Please wait a moment before trying again.',
      retryAfterSeconds: retryAfter,
    });
    return;
  }

  next();
}

function recordFailure(key: string, now: number) {
  const record = loginAttempts.get(key);
  if (!record || now > record.resetAt) {
    loginAttempts.set(key, { count: 1, resetAt: now + WINDOW_MS });
  } else {
    record.count += 1;
  }
}
