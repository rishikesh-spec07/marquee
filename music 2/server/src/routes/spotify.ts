import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { query } from '../config/db.js';
import { requireAuth } from '../middleware/auth.js';

export const spotifyRouter = Router();

interface PendingOAuth {
  userId: number;
  verifier: string;
  platform: 'web' | 'native';
  expiresAt: number;
}

const pendingStates = new Map<string, PendingOAuth>();

function getEncryptionKey(): Buffer {
  const raw = process.env.TOKEN_ENCRYPTION_KEY || process.env.JWT_SECRET || 'marquee-fallback-32-byte-key-pad';
  return crypto.createHash('sha256').update(raw).digest();
}

function encryptToken(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64')}.${tag.toString('base64')}.${enc.toString('base64')}`;
}

function decryptToken(payload: string): string {
  const [ivB64, tagB64, encB64] = payload.split('.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getEncryptionKey(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(encB64, 'base64')), decipher.final()]).toString('utf8');
}

async function ensureSpotifyTable() {
  await query(`
    CREATE TABLE IF NOT EXISTS spotify_connections (
      user_id BIGINT UNSIGNED PRIMARY KEY,
      spotify_user_id VARCHAR(128) NULL,
      refresh_token_enc TEXT NOT NULL,
      scopes VARCHAR(255) NOT NULL DEFAULT '',
      connected_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
}

async function getAccessTokenForUser(userId: number): Promise<string> {
  await ensureSpotifyTable();
  const [rows] = await query<any[]>('SELECT refresh_token_enc FROM spotify_connections WHERE user_id = ?', [userId]);
  if (!rows || rows.length === 0) {
    throw Object.assign(new Error('Spotify not connected'), { status: 401 });
  }
  const refreshToken = decryptToken(rows[0].refresh_token_enc);
  const clientId = process.env.SPOTIFY_CLIENT_ID || '';
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET || '';
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  const res = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }),
  });
  const data: any = await res.json();
  if (!res.ok) {
    throw Object.assign(new Error(data?.error_description || 'Spotify token refresh failed'), { status: res.status });
  }
  if (data.refresh_token) {
    await query('UPDATE spotify_connections SET refresh_token_enc = ? WHERE user_id = ?', [
      encryptToken(data.refresh_token),
      userId,
    ]);
  }
  return data.access_token;
}

spotifyRouter.post('/connect', requireAuth, async (req: Request, res: Response): Promise<void> => {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const redirectUri = process.env.SPOTIFY_REDIRECT_URI;
  if (!clientId || !redirectUri) {
    res.status(503).json({ error: 'Spotify OAuth is not configured on the server.' });
    return;
  }

  const state = crypto.randomBytes(24).toString('hex');
  const verifier = crypto.randomBytes(32).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  const platform = req.body?.platform === 'native' ? 'native' : 'web';

  pendingStates.set(state, {
    userId: req.userId!,
    verifier,
    platform,
    expiresAt: Date.now() + 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    scope: 'playlist-read-private playlist-read-collaborative',
    redirect_uri: redirectUri,
    state,
    code_challenge_method: 'S256',
    code_challenge: challenge,
  });

  res.json({ url: `https://accounts.spotify.com/authorize?${params.toString()}` });
});

spotifyRouter.get('/callback', async (req: Request, res: Response): Promise<void> => {
  const code = String(req.query.code || '');
  const state = String(req.query.state || '');
  const pending = pendingStates.get(state);
  pendingStates.delete(state);

  const webRedirect = `${process.env.WEB_APP_URL || 'https://rishikesh-spec07.github.io/marquee'}/#/spotify`;
  const targetBase = pending?.platform === 'native' ? 'com.marquee.app://spotify' : webRedirect;

  if (!pending || pending.expiresAt < Date.now() || !code) {
    res.redirect(`${targetBase}?status=error`);
    return;
  }

  try {
    const clientId = process.env.SPOTIFY_CLIENT_ID || '';
    const clientSecret = process.env.SPOTIFY_CLIENT_SECRET || '';
    const redirectUri = process.env.SPOTIFY_REDIRECT_URI || '';
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basic}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        code_verifier: pending.verifier,
      }),
    });

    const tokenData: any = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.refresh_token) {
      res.redirect(`${targetBase}?status=error`);
      return;
    }

    await ensureSpotifyTable();
    await query(
      `INSERT INTO spotify_connections (user_id, refresh_token_enc, scopes)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE refresh_token_enc = VALUES(refresh_token_enc), scopes = VALUES(scopes), connected_at = NOW(3)`,
      [pending.userId, encryptToken(tokenData.refresh_token), tokenData.scope || '']
    );

    res.redirect(`${targetBase}?status=ok`);
  } catch {
    res.redirect(`${targetBase}?status=error`);
  }
});

spotifyRouter.get('/playlists', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const token = await getAccessTokenForUser(req.userId!);
    const spRes = await fetch('https://api.spotify.com/v1/me/playlists?limit=50', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (spRes.status === 403) {
      res.status(403).json({ error: 'This Spotify account is not enabled for MARQUEE yet' });
      return;
    }
    if (spRes.status === 429) {
      const retryAfter = spRes.headers.get('Retry-After') || '5';
      res.status(429).json({ error: `Rate limited by Spotify. Retry after ${retryAfter}s.` });
      return;
    }
    const data: any = await spRes.json();
    const items = (data.items || []).map((p: any) => ({
      id: p.id,
      name: p.name,
      trackCount: p.items?.total ?? p.tracks?.total ?? 0,
      snapshotId: p.snapshot_id,
      url: p.external_urls?.spotify || '',
      coverArt: p.images?.[0]?.url || '',
    }));
    res.json({ playlists: items });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Failed to load Spotify playlists' });
  }
});

spotifyRouter.post('/import', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    const playlistId = String(req.body?.playlistId || '').trim();
    if (!playlistId) {
      res.status(400).json({ error: 'playlistId is required' });
      return;
    }
    const token = await getAccessTokenForUser(req.userId!);
    const spRes = await fetch(`https://api.spotify.com/v1/playlists/${encodeURIComponent(playlistId)}/items?limit=100`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (spRes.status === 403) {
      res.status(403).json({ error: 'Spotify only shares tracks of playlists you own or collaborate on' });
      return;
    }
    const data: any = await spRes.json();
    const rawItems = data.items || [];
    if (rawItems.length === 0) {
      res.status(404).json({ error: 'Spotify only shares tracks of playlists you own or collaborate on' });
      return;
    }
    const tracks = rawItems
      .map((entry: any) => entry.item || entry.track)
      .filter(Boolean)
      .map((t: any) => ({
        title: t.name || 'Unknown Track',
        artist: (t.artists || []).map((a: any) => a.name).join(', ') || 'Unknown Artist',
        album: t.album?.name || '',
        duration: Math.round(Number(t.duration_ms || 0) / 1000),
      }));
    res.json({ tracks });
  } catch (err: any) {
    res.status(err?.status || 500).json({ error: err?.message || 'Failed to import playlist' });
  }
});

spotifyRouter.delete('/connection', requireAuth, async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureSpotifyTable();
    await query('DELETE FROM spotify_connections WHERE user_id = ?', [req.userId]);
    res.json({ success: true });
  } catch {
    res.status(500).json({ error: 'Failed to disconnect Spotify' });
  }
});
