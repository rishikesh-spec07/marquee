import { Router, Request, Response } from 'express';
import { optionalAuth } from '../middleware/auth.js';
import { query } from '../config/db.js';

export const userRouter = Router();

// In-memory fallback stores for profile & settings
const guestProfiles: Record<string, any> = {};
const guestSettings: Record<string, any> = {};

function getIdentifier(req: Request): string {
  if (req.userId) return `user_${req.userId}`;
  const guestHeader = req.headers['x-guest-id'] || req.headers['x-client-id'];
  if (guestHeader && typeof guestHeader === 'string') return `guest_${guestHeader}`;
  return 'guest_default';
}

const DEFAULT_PROFILE = {
  name: 'Nova Ross',
  email: 'nova.ross@marquee.fm',
  username: '@novaross',
  role: 'Verified Sound Designer',
  avatarUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600&auto=format&fit=crop&q=80',
  location: 'Tokyo, Japan',
  monthlyListeners: '142,890',
  followersCount: 14200,
  followingCount: 384,
  tagline: 'Crafting spatial audio landscapes for Apple Vision Pro.',
  bio: 'Audio director, sound designer, and producer building next-generation spatial computing soundscapes.',
  genres: ['Synth-pop', 'Dream pop', 'Downtempo', 'Chillwave']
};

const DEFAULT_SETTINGS = {
  artistThemeColor: '#1DB954',
  artistThemeName: 'Spotify Emerald',
  themeMode: 'vision-glass',
  enableSpatialGlow: true,
  enableCursorFollower: true,
  streamingQuality: 'lossless',
  smartAdaptiveBitrate: true,
  smartAudioEnhancer: true,
  smartSilenceDetection: true,
  smartSleepTimer: 0,
  smartAutoCacheClean: true,
  normalizeVolume: true,
  volumeLevel: 'normal',
  crossfadeDuration: 4,
  gaplessPlayback: true,
  spatialSurroundEngine: true,
  autoPlaySimilar: true,
  autoShowLyrics: true,
  showCanvasVideo: true,
  desktopNotifications: false,
  privateSession: false,
  shareListeningActivity: true,
  showTopGenresPublic: true,
  showRecentlyPlayedProfile: true,
  cacheSizeBytes: 1420000000
};

// GET /api/user/profile
userRouter.get('/profile', optionalAuth, async (req: Request, res: Response) => {
  const id = getIdentifier(req);

  if (req.userId) {
    try {
      const [rows] = await query<any[]>('SELECT * FROM users WHERE id = ?', [req.userId]);
      if (rows && rows.length > 0) {
        const u = rows[0];
        res.json({
          profile: {
            ...DEFAULT_PROFILE,
            name: u.display_name || u.username,
            email: u.email,
            username: u.username,
            avatarUrl: u.avatar_url || DEFAULT_PROFILE.avatarUrl,
            ...(guestProfiles[id] || {})
          }
        });
        return;
      }
    } catch (e) {}
  }

  const profile = guestProfiles[id] || DEFAULT_PROFILE;
  res.json({ profile });
});

// PUT /api/user/profile
userRouter.put('/profile', optionalAuth, async (req: Request, res: Response) => {
  const id = getIdentifier(req);
  const updates = req.body;

  const current = guestProfiles[id] || DEFAULT_PROFILE;
  const updated = { ...current, ...updates };
  guestProfiles[id] = updated;

  if (req.userId) {
    try {
      await query(
        'UPDATE users SET display_name = ?, avatar_url = ? WHERE id = ?',
        [updated.name, updated.avatarUrl, req.userId]
      );
    } catch (e) {}
  }

  res.json({
    success: true,
    message: 'Profile updated successfully',
    profile: updated
  });
});

// GET /api/user/settings
userRouter.get('/settings', optionalAuth, async (req: Request, res: Response) => {
  const id = getIdentifier(req);

  if (req.userId) {
    try {
      const [rows] = await query<any[]>('SELECT * FROM user_settings WHERE user_id = ?', [req.userId]);
      if (rows && rows.length > 0) {
        const s = rows[0];
        res.json({
          settings: {
            ...DEFAULT_SETTINGS,
            artistThemeColor: s.theme_color || DEFAULT_SETTINGS.artistThemeColor,
            streamingQuality: s.streaming_quality || DEFAULT_SETTINGS.streamingQuality,
            gaplessPlayback: s.gapless_playback !== 0,
            crossfadeDuration: Number(s.crossfade_duration || DEFAULT_SETTINGS.crossfadeDuration),
            ...(guestSettings[id] || {})
          }
        });
        return;
      }
    } catch (e) {}
  }

  const settings = guestSettings[id] || DEFAULT_SETTINGS;
  res.json({ settings });
});

// PUT /api/user/settings
userRouter.put('/settings', optionalAuth, async (req: Request, res: Response) => {
  const id = getIdentifier(req);
  const updates = req.body;

  const current = guestSettings[id] || DEFAULT_SETTINGS;
  const updated = { ...current, ...updates };
  guestSettings[id] = updated;

  if (req.userId) {
    try {
      await query(
        `INSERT INTO user_settings (user_id, theme_color, streaming_quality, gapless_playback, crossfade_duration)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           theme_color = VALUES(theme_color),
           streaming_quality = VALUES(streaming_quality),
           gapless_playback = VALUES(gapless_playback),
           crossfade_duration = VALUES(crossfade_duration)`,
        [
          req.userId,
          updated.artistThemeColor,
          updated.streamingQuality,
          updated.gaplessPlayback ? 1 : 0,
          updated.crossfadeDuration
        ]
      );
    } catch (e) {}
  }

  res.json({
    success: true,
    message: 'Settings updated successfully',
    settings: updated
  });
});
