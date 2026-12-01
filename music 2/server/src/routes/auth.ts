import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query } from '../config/db.js';
import { config } from '../config/env.js';
import {
  hashPassword,
  verifyPassword,
  hashToken,
  generateRefreshToken,
  generateResetToken,
  signAccessToken,
} from '../services/authService.js';
import { requireAuth } from '../middleware/auth.js';
import { loginRateLimiter } from '../middleware/rateLimiter.js';

export const authRouter = Router();

const COOKIE_NAME = 'marquee_refresh_token';
const REFRESH_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export function isHttpsRequest(req: Request): boolean {
  return (
    req.secure ||
    req.protocol === 'https' ||
    req.headers['x-forwarded-proto'] === 'https' ||
    config.cookieSecure
  );
}

function isNativeClient(req: Request): boolean {
  return String(req.headers['x-client'] || '').toLowerCase() === 'native';
}

function setRefreshCookie(req: Request, res: Response, rawToken: string) {
  const isSecure = isHttpsRequest(req);
  res.cookie(COOKIE_NAME, rawToken, {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'none' : 'lax',
    maxAge: REFRESH_MAX_AGE_MS,
    path: '/',
  });
}

function clearRefreshCookie(req: Request, res: Response) {
  const isSecure = isHttpsRequest(req);
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: isSecure,
    sameSite: isSecure ? 'none' : 'lax',
    path: '/',
  });
}

// -------------------------------------------------------------
// POST /auth/signup
// -------------------------------------------------------------
const SignupSchema = z.object({
  email: z.string().email('Invalid email address').max(255),
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(50, 'Username cannot exceed 50 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
  displayName: z.string().max(100).optional(),
  avatarUrl: z.string().max(500).optional(),
});

authRouter.post('/signup', async (req: Request, res: Response): Promise<void> => {
  try {
    const parse = SignupSchema.safeParse(req.body);
    if (!parse.success) {
      res.status(400).json({ error: parse.error.issues[0].message });
      return;
    }

    const { email, username, password, displayName, avatarUrl } = parse.data;
    const cleanEmail = email.trim().toLowerCase();
    const cleanUsername = username.trim().toLowerCase();
    const cleanDisplayName = (displayName || cleanUsername).trim();

    // Check if email or username already exists
    const [existing] = await query<any[]>(
      'SELECT id, email, username FROM users WHERE email = ? OR username = ? LIMIT 1',
      [cleanEmail, cleanUsername]
    );

    if (existing && existing.length > 0) {
      if (existing[0].email === cleanEmail) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }
      if (existing[0].username === cleanUsername) {
        res.status(409).json({ error: 'This username is already taken. Please choose another.' });
        return;
      }
    }

    // Hash password with bcrypt cost 12
    const passwordHash = await hashPassword(password);

    // Insert user
    const [insertResult] = await query<any>(
      `INSERT INTO users (email, username, display_name, password_hash, avatar_url, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, NOW())`,
      [
        cleanEmail,
        cleanUsername,
        cleanDisplayName,
        passwordHash,
        avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80',
      ]
    );

    const userId = Number(insertResult.insertId);

    // Initialize user settings
    await query(
      `INSERT INTO user_settings (user_id, music_languages, cover_animation, settings)
       VALUES (?, ?, 1, ?)
       ON DUPLICATE KEY UPDATE updated_at = NOW()`,
      [userId, JSON.stringify(['hi', 'en']), JSON.stringify({ theme: 'vision-glass' })]
    );

    // Generate tokens
    const accessToken = signAccessToken({ userId, email: cleanEmail, username: cleanUsername });
    const rawRefreshToken = generateRefreshToken();
    const refreshTokenHash = hashToken(rawRefreshToken);

    const userAgent = req.headers['user-agent']?.slice(0, 255) || null;
    const ipAddress = (req.ip || req.socket.remoteAddress || '').slice(0, 45) || null;

    // Save refresh token hash only
    await query(
      `INSERT INTO refresh_tokens (user_id, token_hash, user_agent, ip_address, expires_at, created_at)
       VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 30 DAY), NOW())`,
      [userId, refreshTokenHash, userAgent, ipAddress]
    );

    setRefreshCookie(req, res, rawRefreshToken);

    res.status(201).json({
      message: 'Account created successfully.',
      accessToken,
      ...(isNativeClient(req) ? { refreshToken: rawRefreshToken } : {}),
      user: {
        id: userId,
        email: cleanEmail,
        username: cleanUsername,
        displayName: cleanDisplayName,
        avatarUrl: avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=300&auto=format&fit=crop&q=80',
      },
    });
  } catch (err: any) {
    console.error('[AUTH] Signup error:', err);
    res.status(500).json({ error: 'Failed to create account. Please try again.' });
  }
});

// -------------------------------------------------------------
// POST /auth/login
// -------------------------------------------------------------
const LoginSchema = z.object({
  email: z.string().optional(),
  username: z.string().optional(),
  emailOrUsername: z.string().optional(),
  password: z.string().min(1, 'Password is required'),
});

authRouter.post('/login', loginRateLimiter, async (req: Request, res: Response): Promise<void> => {
  try {
    const parse = LoginSchema.safeParse(req.body);
    if (!parse.success) {
      res.status(400).json({ error: 'Invalid login details.' });
      return;
    }

    const { email, username, emailOrUsername, password } = parse.data;
    const rawIdentifier = (emailOrUsername || email || username || '').trim();

    if (!rawIdentifier) {
      res.status(400).json({ error: 'Please enter your email or username.' });
      return;
    }

    const cleanIdentifier = rawIdentifier.toLowerCase();

    // Query user by email or username
    const [rows] = await query<any[]>(
      `SELECT id, email, username, display_name, password_hash, avatar_url, is_active 
       FROM users 
       WHERE email = ? OR username = ? 
       LIMIT 1`,
      [cleanIdentifier, cleanIdentifier]
    );

    if (!rows || rows.length === 0) {
      // Generic error message
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const user = rows[0];

    if (!user.is_active) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    // Verify password
    const isPasswordValid = await verifyPassword(password, user.password_hash);
    if (!isPasswordValid) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const userId = Number(user.id);

    // Update last login
    await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [userId]);

    // Issue tokens
    const accessToken = signAccessToken({ userId, email: user.email, username: user.username });
    const rawRefreshToken = generateRefreshToken();
    const refreshTokenHash = hashToken(rawRefreshToken);

    const userAgent = req.headers['user-agent']?.slice(0, 255) || null;
    const ipAddress = (req.ip || req.socket.remoteAddress || '').slice(0, 45) || null;

    // Store only SHA-256 of refresh token
    await query(
      `INSERT INTO refresh_tokens (user_id, token_hash, user_agent, ip_address, expires_at, created_at)
       VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 30 DAY), NOW())`,
      [userId, refreshTokenHash, userAgent, ipAddress]
    );

    setRefreshCookie(req, res, rawRefreshToken);

    res.json({
      message: 'Logged in successfully.',
      accessToken,
      ...(isNativeClient(req) ? { refreshToken: rawRefreshToken } : {}),
      user: {
        id: userId,
        email: user.email,
        username: user.username,
        displayName: user.display_name || user.username,
        avatarUrl: user.avatar_url,
      },
    });
  } catch (err: any) {
    console.error('[AUTH] Login error:', err);
    res.status(500).json({ error: 'An unexpected error occurred during login.' });
  }
});

// -------------------------------------------------------------
// POST /auth/logout
// -------------------------------------------------------------
authRouter.post('/logout', async (req: Request, res: Response): Promise<void> => {
  try {
    const nativeToken = isNativeClient(req)
      ? req.body?.refreshToken || req.headers.authorization?.replace(/^Bearer\s+/i, '').trim()
      : undefined;
    const rawRefreshToken = req.cookies?.[COOKIE_NAME] || nativeToken;
    if (rawRefreshToken) {
      const tokenHash = hashToken(rawRefreshToken);
      await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = ?', [tokenHash]);
    }

    clearRefreshCookie(req, res);
    res.json({ success: true, message: 'Logged out successfully.' });
  } catch (err) {
    console.error('[AUTH] Logout error:', err);
    clearRefreshCookie(req, res);
    res.json({ success: true });
  }
});

// -------------------------------------------------------------
// POST /auth/refresh (Token Rotation)
// -------------------------------------------------------------
authRouter.post('/refresh', async (req: Request, res: Response): Promise<void> => {
  try {
    const nativeToken = isNativeClient(req)
      ? req.body?.refreshToken || req.headers.authorization?.replace(/^Bearer\s+/i, '').trim()
      : undefined;
    const rawRefreshToken = req.cookies?.[COOKIE_NAME] || nativeToken;
    if (!rawRefreshToken) {
      res.status(401).json({ error: 'No refresh token provided.' });
      return;
    }

    const currentHash = hashToken(rawRefreshToken);

    // Look up token in database
    const [tokens] = await query<any[]>(
      `SELECT rt.id, rt.user_id, rt.expires_at, rt.revoked_at, u.email, u.username, u.display_name, u.avatar_url, u.is_active
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = ?
       LIMIT 1`,
      [currentHash]
    );

    if (!tokens || tokens.length === 0) {
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'Invalid refresh session.' });
      return;
    }

    const record = tokens[0];

    // Check revocation or expiration
    if (record.revoked_at !== null || new Date(record.expires_at).getTime() < Date.now()) {
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'Refresh token has expired or was revoked. Please log in.' });
      return;
    }

    if (!record.is_active) {
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'User account is inactive.' });
      return;
    }

    const userId = Number(record.user_id);

    // 1. Revoke the old token (Rotation)
    await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?', [record.id]);

    // 2. Generate new refresh token & access token
    const newRawRefreshToken = generateRefreshToken();
    const newRefreshTokenHash = hashToken(newRawRefreshToken);

    const userAgent = req.headers['user-agent']?.slice(0, 255) || null;
    const ipAddress = (req.ip || req.socket.remoteAddress || '').slice(0, 45) || null;

    await query(
      `INSERT INTO refresh_tokens (user_id, token_hash, user_agent, ip_address, expires_at, created_at)
       VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 30 DAY), NOW())`,
      [userId, newRefreshTokenHash, userAgent, ipAddress]
    );

    const newAccessToken = signAccessToken({
      userId,
      email: record.email,
      username: record.username,
    });

    setRefreshCookie(req, res, newRawRefreshToken);

    res.json({
      accessToken: newAccessToken,
      ...(isNativeClient(req) ? { refreshToken: newRawRefreshToken } : {}),
      user: {
        id: userId,
        email: record.email,
        username: record.username,
        displayName: record.display_name || record.username,
        avatarUrl: record.avatar_url,
      },
    });
  } catch (err: any) {
    console.error('[AUTH] Refresh error:', err);
    clearRefreshCookie(req, res);
    res.status(500).json({ error: 'Failed to refresh authentication session.' });
  }
});

// -------------------------------------------------------------
// GET /me
// -------------------------------------------------------------
authRouter.get('/me', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const [rows] = await query<any[]>(
      `SELECT id, email, username, display_name, avatar_url, created_at, last_login_at 
       FROM users 
       WHERE id = ? 
       LIMIT 1`,
      [req.userId]
    );

    if (!rows || rows.length === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const u = rows[0];
    res.json({
      user: {
        id: Number(u.id),
        email: u.email,
        username: u.username,
        displayName: u.display_name || u.username,
        avatarUrl: u.avatar_url,
        createdAt: u.created_at,
        lastLoginAt: u.last_login_at,
      },
    });
  } catch (err: any) {
    console.error('[AUTH] GET /me error:', err);
    res.status(500).json({ error: 'Failed to load profile.' });
  }
});

// -------------------------------------------------------------
// PATCH /me
// -------------------------------------------------------------
const UpdateProfileSchema = z.object({
  displayName: z.string().min(1).max(100).optional(),
  avatarUrl: z.string().max(500).optional(),
});

authRouter.patch('/me', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const parse = UpdateProfileSchema.safeParse(req.body);
    if (!parse.success) {
      res.status(400).json({ error: parse.error.issues[0].message });
      return;
    }

    const updates: string[] = [];
    const values: any[] = [];

    if (parse.data.displayName !== undefined) {
      updates.push('display_name = ?');
      values.push(parse.data.displayName.trim());
    }

    if (parse.data.avatarUrl !== undefined) {
      updates.push('avatar_url = ?');
      values.push(parse.data.avatarUrl);
    }

    if (updates.length === 0) {
      res.status(400).json({ error: 'No fields to update.' });
      return;
    }

    values.push(req.userId);
    await query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values);

    const [rows] = await query<any[]>(
      `SELECT id, email, username, display_name, avatar_url, created_at FROM users WHERE id = ?`,
      [req.userId]
    );

    const u = rows[0];
    res.json({
      message: 'Profile updated successfully.',
      user: {
        id: Number(u.id),
        email: u.email,
        username: u.username,
        displayName: u.display_name || u.username,
        avatarUrl: u.avatar_url,
      },
    });
  } catch (err: any) {
    console.error('[AUTH] PATCH /me error:', err);
    res.status(500).json({ error: 'Failed to update profile.' });
  }
});

// -------------------------------------------------------------
// POST /auth/forgot-password
// -------------------------------------------------------------
authRouter.post('/forgot-password', async (req: Request, res: Response): Promise<void> => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    if (!email) {
      res.status(400).json({ error: 'Please enter your email address.' });
      return;
    }

    const [users] = await query<any[]>('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);

    if (users && users.length > 0) {
      const userId = Number(users[0].id);
      const rawResetToken = generateResetToken();
      const resetTokenHash = hashToken(rawResetToken);

      // Save token hash valid for 1 hour
      await query(
        `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at)
         VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 1 HOUR), NOW())`,
        [userId, resetTokenHash]
      );

      // In development / if no mailer configured, log the reset URL
      const hostOrigin = req.headers.origin || `http://localhost:${config.port}`;
      const resetLink = `${hostOrigin}/?resetToken=${rawResetToken}`;
      console.log(`\n============================================================`);
      console.log(`[AUTH] Password Reset Request for ${email}`);
      console.log(`[AUTH] Reset Token: ${rawResetToken}`);
      console.log(`[AUTH] Reset Link:  ${resetLink}`);
      console.log(`============================================================\n`);
    }

    // Always respond with generic success to prevent email enumeration
    res.json({
      message: 'If an account exists with that email, a password reset link has been generated.',
    });
  } catch (err: any) {
    console.error('[AUTH] forgot-password error:', err);
    res.status(500).json({ error: 'Failed to process password reset request.' });
  }
});

// -------------------------------------------------------------
// POST /auth/reset-password
// -------------------------------------------------------------
const ResetPasswordSchema = z.object({
  token: z.string().min(1, 'Token is required'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters long'),
});

authRouter.post('/reset-password', async (req: Request, res: Response): Promise<void> => {
  try {
    const parse = ResetPasswordSchema.safeParse(req.body);
    if (!parse.success) {
      res.status(400).json({ error: parse.error.issues[0].message });
      return;
    }

    const { token, newPassword } = parse.data;
    const tokenHash = hashToken(token.trim());

    // Find valid unused token
    const [rows] = await query<any[]>(
      `SELECT id, user_id, expires_at, used_at 
       FROM password_reset_tokens 
       WHERE token_hash = ? AND used_at IS NULL 
       LIMIT 1`,
      [tokenHash]
    );

    if (!rows || rows.length === 0) {
      res.status(400).json({ error: 'Invalid or already used password reset link.' });
      return;
    }

    const resetRecord = rows[0];
    if (new Date(resetRecord.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'This password reset link has expired. Please request a new one.' });
      return;
    }

    const userId = Number(resetRecord.user_id);

    // Hash new password with bcrypt 12
    const passwordHash = await hashPassword(newPassword);

    // Update user password
    await query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);

    // Mark token as used
    await query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?', [resetRecord.id]);

    // Revoke all existing refresh tokens for security
    await query('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ?', [userId]);

    res.json({ message: 'Your password has been successfully reset. You can now log in.' });
  } catch (err: any) {
    console.error('[AUTH] reset-password error:', err);
    res.status(500).json({ error: 'Failed to reset password.' });
  }
});
