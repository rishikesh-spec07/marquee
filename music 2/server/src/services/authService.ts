import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';

export interface TokenUser {
  userId: number;
  email: string;
  username: string;
}

const BCRYPT_ROUNDS = 12;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function generateRefreshToken(): string {
  return crypto.randomBytes(40).toString('hex');
}

export function generateResetToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function signAccessToken(payload: TokenUser): string {
  return jwt.sign(
    {
      ...payload,
      jti: crypto.randomUUID(),
    },
    config.jwtSecret,
    {
      expiresIn: '15m',
    }
  );
}

export function verifyAccessToken(token: string): TokenUser | null {
  try {
    const decoded = jwt.verify(token, config.jwtSecret) as any;
    if (decoded && decoded.userId) {
      return {
        userId: Number(decoded.userId),
        email: decoded.email,
        username: decoded.username,
      };
    }
    return null;
  } catch {
    return null;
  }
}
