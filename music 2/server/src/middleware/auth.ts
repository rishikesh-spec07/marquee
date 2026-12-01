import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, TokenUser } from '../services/authService.js';

declare global {
  namespace Express {
    interface Request {
      user?: TokenUser;
      userId?: number;
    }
  }
}

export function extractAccessToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.substring(7).trim();
  }
  if (req.cookies && req.cookies.access_token) {
    return req.cookies.access_token;
  }
  return null;
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractAccessToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const user = verifyAccessToken(token);
  if (!user) {
    res.status(401).json({ error: 'Session expired or invalid. Please refresh token or log in again.' });
    return;
  }

  req.user = user;
  req.userId = user.userId;
  next();
}

export function optionalAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractAccessToken(req);
  if (token) {
    const user = verifyAccessToken(token);
    if (user) {
      req.user = user;
      req.userId = user.userId;
    }
  }
  next();
}
