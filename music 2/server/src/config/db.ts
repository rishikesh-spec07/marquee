import mysql, { Pool, PoolConnection } from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { config } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
const STORE_FILE = path.join(DATA_DIR, 'dev_store.json');

let pool: Pool | null = null;
let isUsingMock = (config.nodeEnv === 'test' && process.env.RUN_REAL_DB_TESTS !== 'true') || config.allowMemoryDb;

// In-Memory Database for local testing / offline fallback with automatic JSON persistence
export const mockDb = {
  users: [] as any[],
  refresh_tokens: [] as any[],
  password_reset_tokens: [] as any[],
  tracks: [] as any[],
  liked_tracks: [] as any[],
  playlists: [] as any[],
  playlist_tracks: [] as any[],
  play_history: [] as any[],
  lyrics_offsets: [] as any[],
  recent_searches: [] as any[],
  user_settings: [] as any[],
  watchlist: [] as any[],
  watch_progress: [] as any[],
  content_sources: [
    {
      id: 1,
      tmdb_id: 10331,
      media_type: 'movie',
      kind: 'internet_archive',
      source_ref: 'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4',
      quality: '1080p',
      language: 'en',
      license_note: 'Creative Commons Attribution 3.0 (Peach Open Movie Project)',
      verified_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    },
    {
      id: 2,
      tmdb_id: 4808,
      media_type: 'movie',
      kind: 'internet_archive',
      source_ref: 'https://archive.org/download/ElephantsDream/ed_1024_512kb.mp4',
      quality: '1080p',
      language: 'en',
      license_note: 'Creative Commons Attribution 2.5 (Orange Open Movie Project)',
      verified_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    },
    {
      id: 3,
      tmdb_id: 10378,
      media_type: 'movie',
      kind: 'licensed_file',
      source_ref: 'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4',
      quality: '1080p',
      language: 'en',
      license_note: 'Creative Commons Attribution 3.0 (Blender Foundation / Peach Open Movie Project)',
      verified_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    },
    {
      id: 4,
      tmdb_id: 45745,
      media_type: 'movie',
      kind: 'licensed_file',
      source_ref: 'https://archive.org/download/Sintel/sintel-2048-surround.mp4',
      quality: '1080p',
      language: 'en',
      license_note: 'Creative Commons Attribution 3.0 (Blender Foundation / Durian Open Movie Project)',
      verified_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    },
    {
      id: 5,
      tmdb_id: 129202,
      media_type: 'movie',
      kind: 'licensed_file',
      source_ref: 'https://archive.org/download/Tears-of-Steel/tears_of_steel_720p.mp4',
      quality: '1080p',
      language: 'en',
      license_note: 'Creative Commons Attribution 3.0 (Blender Foundation / Mango Open Movie Project)',
      verified_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    }
  ] as any[],
  autoId: 1,
};

function loadMockDb(): void {
  // Never load persisted state in test environment to guarantee clean test isolation
  if (config.nodeEnv === 'test') return;
  try {
    if (fs.existsSync(STORE_FILE)) {
      const content = fs.readFileSync(STORE_FILE, 'utf-8');
      const data = JSON.parse(content);
      if (data && typeof data === 'object') {
        Object.assign(mockDb, data);
        console.log(`[DB] Loaded persistent data store (${mockDb.users.length} users, ${mockDb.playlists.length} playlists, ${mockDb.liked_tracks.length} likes)`);
      }
    }
  } catch (err: any) {
    console.warn('[DB] Could not load persisted store:', err?.message);
  }
}

let saveDebounceTimer: any = null;
export function saveMockDb(): void {
  // Never persist state during unit tests
  if (config.nodeEnv === 'test') return;
  if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(() => {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(STORE_FILE, JSON.stringify(mockDb, null, 2), 'utf-8');
    } catch (err: any) {
      console.warn('[DB] Could not save persistent store:', err?.message);
    }
  }, 100);
}

// Load persisted data on module initialization
loadMockDb();

export function getPool(): Pool {
  if (!pool) {
    pool = mysql.createPool({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      database: config.db.name,
      waitForConnections: true,
      connectionLimit: 5,
      queueLimit: 0,
      enableKeepAlive: true,
      keepAliveInitialDelay: 10000,
      charset: 'utf8mb4',
      dateStrings: true,
      timezone: '+00:00',
      ...(config.db.ssl
        ? {
            ssl: {
              minVersion: 'TLSv1.2',
              rejectUnauthorized: true,
            },
          }
        : {}),
    });
  }
  return pool;
}

export function isUsingMemoryDb(): boolean {
  return isUsingMock;
}

export function setUsingMemoryDb(val: boolean): void {
  isUsingMock = val;
}

export async function testDbConnection(): Promise<boolean> {
  const maxAttempts = config.nodeEnv === 'test' ? 1 : 5;
  let lastErr: any = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const p = getPool();
      await p.query('SELECT 1 as is_alive');
      console.log('[DB] MySQL database connected successfully to', config.db.name, 'on', `${config.db.host}:${config.db.port}`);
      isUsingMock = false;
      return true;
    } catch (err: any) {
      lastErr = err;
      if (attempt < maxAttempts && !config.allowMemoryDb) {
        console.warn(`[DB] Connection attempt ${attempt}/${maxAttempts} failed (${err.message}). Retrying in 3s...`);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
  }

  const err = lastErr;
  {
    // Emulator may run ONLY when explicitly allowed (ALLOW_MEMORY_DB=true) or in test environment (NODE_ENV=test)
    if (config.nodeEnv === 'test' || config.allowMemoryDb) {
      isUsingMock = true;
      console.warn('\n' + '!'.repeat(74));
      console.warn(' [DB WARNING] IN-MEMORY DATABASE ACTIVE!');
      console.warn(' memory DB: data is NOT persisted');
      console.warn(` Could not connect to MySQL at ${config.db.host}:${config.db.port} (${err.message}).`);
      console.warn(' Operating in-memory because ALLOW_MEMORY_DB=true or NODE_ENV=test is set.');
      console.warn('!'.repeat(74) + '\n');
      return false;
    }

    // In all other environments, exit with a clear error instead of silently using the emulator
    console.error('\n' + '='.repeat(74));
    console.error(' [FATAL DB ERROR] COULD NOT CONNECT TO MYSQL DATABASE');
    console.error('='.repeat(74));
    console.error(` Host:     ${config.db.host}:${config.db.port}`);
    console.error(` Database: ${config.db.name}`);
    console.error(` User:     ${config.db.user}`);
    console.error(` Error:    ${err.message}`);
    console.error('');
    console.error(` The MARQUEE API requires a running MySQL 8 database in ${config.nodeEnv} environment.`);
    console.error(' Silently falling back to the in-memory emulator is disallowed.');
    console.error('');
    console.error(' Remediation:');
    console.error(' 1. Start MySQL 8 service and import schema: mysql -u ... < marquee_schema.sql');
    console.error(' 2. Verify DB_HOST, DB_PORT, DB_USER, DB_PASSWORD in server/.env');
    console.error(' 3. To explicitly permit in-memory emulation for offline dev, set ALLOW_MEMORY_DB=true in .env');
    console.error('='.repeat(74) + '\n');

    process.exit(1);
  }
}

/**
 * Executes a query with real MySQL, falling back to mock storage only if explicitly permitted.
 */
export async function query<T = any>(sql: string, params: any[] = []): Promise<[T, any]> {
  if (!isUsingMock) {
    try {
      const p = getPool();
      return (await p.query(sql, params)) as unknown as [T, any];
    } catch (err: any) {
      const isConnError =
        err.code === 'ECONNREFUSED' ||
        err.code === 'ER_BAD_DB_ERROR' ||
        err.code === 'ER_ACCESS_DENIED_ERROR' ||
        err.code === 'ENOTFOUND' ||
        err.code === 'ETIMEDOUT' ||
        String(err.message || '').includes('ECONNREFUSED');

      if (isConnError && (config.allowMemoryDb || config.nodeEnv === 'test')) {
        isUsingMock = true;
        return runMockQuery<T>(sql, params);
      }
      throw err;
    }
  }

  return runMockQuery<T>(sql, params);
}

/**
 * In-Memory Query Emulator for zero-downtime tests and fallback
 */
function runMockQuery<T>(sql: string, params: any[]): [T, any] {
  const norm = sql.trim().replace(/\s+/g, ' ');

  // 1. SELECT FROM users WHERE email = ? OR username = ?
  if (norm.includes('FROM users WHERE email = ? OR username = ?')) {
    const identifier = String(params[0] || '').toLowerCase();
    const found = mockDb.users.filter((u) => u.email === identifier || u.username === identifier);
    return [found as unknown as T, null];
  }

  // 2. SELECT id FROM users WHERE email = ?
  if (norm.includes('FROM users WHERE email = ?')) {
    const email = String(params[0] || '').toLowerCase();
    const found = mockDb.users.filter((u) => u.email === email);
    return [found as unknown as T, null];
  }

  // 3. SELECT FROM users WHERE id = ?
  if (norm.includes('FROM users WHERE id = ?')) {
    const id = Number(params[0]);
    const found = mockDb.users.filter((u) => u.id === id);
    return [found as unknown as T, null];
  }

  // 4. INSERT INTO users
  if (norm.startsWith('INSERT INTO users')) {
    const id = mockDb.autoId++;
    const [email, username, display_name, password_hash, avatar_url] = params;
    const user = {
      id,
      email,
      username,
      display_name,
      password_hash,
      avatar_url,
      is_active: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      last_login_at: new Date().toISOString(),
    };
    mockDb.users.push(user);
    saveMockDb();
    return [{ insertId: id, affectedRows: 1 } as unknown as T, null];
  }

  // 5. UPDATE users
  if (norm.startsWith('UPDATE users SET last_login_at = NOW() WHERE id = ?')) {
    const id = Number(params[0]);
    const u = mockDb.users.find((x) => x.id === id);
    if (u) {
      u.last_login_at = new Date().toISOString();
      saveMockDb();
    }
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.startsWith('UPDATE users SET password_hash = ? WHERE id = ?')) {
    const [hash, id] = params;
    const u = mockDb.users.find((x) => x.id === Number(id));
    if (u) {
      u.password_hash = hash;
      saveMockDb();
    }
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.startsWith('UPDATE users SET display_name = ?, avatar_url = ? WHERE id = ?')) {
    const [name, avatar, id] = params;
    const u = mockDb.users.find((x) => x.id === Number(id));
    if (u) {
      if (name !== undefined) u.display_name = name;
      if (avatar !== undefined) u.avatar_url = avatar;
      u.updated_at = new Date().toISOString();
      saveMockDb();
    }
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  // 6. INSERT INTO refresh_tokens
  if (norm.startsWith('INSERT INTO refresh_tokens')) {
    const id = mockDb.autoId++;
    const [user_id, token_hash, user_agent, ip_address] = params;
    mockDb.refresh_tokens.push({
      id,
      user_id: Number(user_id),
      token_hash,
      user_agent,
      ip_address,
      expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
      revoked_at: null,
      created_at: new Date().toISOString(),
    });
    saveMockDb();
    return [{ insertId: id, affectedRows: 1 } as unknown as T, null];
  }

  // 7. SELECT refresh_tokens
  if (norm.includes('FROM refresh_tokens rt JOIN users u')) {
    const hash = params[0];
    const token = mockDb.refresh_tokens.find((t) => t.token_hash === hash);
    if (!token) return [[] as unknown as T, null];
    const user = mockDb.users.find((u) => u.id === token.user_id);
    if (!user) return [[] as unknown as T, null];

    const joined = [{
      id: token.id,
      user_id: token.user_id,
      expires_at: token.expires_at,
      revoked_at: token.revoked_at,
      email: user.email,
      username: user.username,
      display_name: user.display_name,
      avatar_url: user.avatar_url,
      is_active: user.is_active,
    }];
    return [joined as unknown as T, null];
  }

  // 8. UPDATE refresh_tokens SET revoked_at = NOW()
  if (norm.includes('UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = ?')) {
    const hash = params[0];
    const t = mockDb.refresh_tokens.find((x) => x.token_hash === hash);
    if (t) t.revoked_at = new Date().toISOString();
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('UPDATE refresh_tokens SET revoked_at = NOW() WHERE id = ?')) {
    const id = Number(params[0]);
    const t = mockDb.refresh_tokens.find((x) => x.id === id);
    if (t) t.revoked_at = new Date().toISOString();
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ?')) {
    const uid = Number(params[0]);
    mockDb.refresh_tokens.forEach((x) => {
      if (x.user_id === uid) x.revoked_at = new Date().toISOString();
    });
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  // 9. password_reset_tokens
  if (norm.startsWith('INSERT INTO password_reset_tokens')) {
    const id = mockDb.autoId++;
    const [user_id, token_hash] = params;
    mockDb.password_reset_tokens.push({
      id,
      user_id: Number(user_id),
      token_hash,
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      used_at: null,
      created_at: new Date().toISOString(),
    });
    return [{ insertId: id, affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('FROM password_reset_tokens WHERE token_hash = ?')) {
    const hash = params[0];
    const found = mockDb.password_reset_tokens.filter((r) => r.token_hash === hash && !r.used_at);
    return [found as unknown as T, null];
  }

  if (norm.startsWith('UPDATE password_reset_tokens SET used_at = NOW()')) {
    const id = Number(params[0]);
    const r = mockDb.password_reset_tokens.find((x) => x.id === id);
    if (r) r.used_at = new Date().toISOString();
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  // 10. tracks table
  if (norm.startsWith('INSERT INTO tracks')) {
    const [video_id, title, artist, album, thumbnail_url, duration_seconds, language, category, is_embeddable] = params;
    const existing = mockDb.tracks.find((t) => t.video_id === video_id);
    if (existing) {
      existing.title = title;
      existing.artist = artist;
      existing.album = album || existing.album;
      existing.thumbnail_url = thumbnail_url || existing.thumbnail_url;
      existing.duration_seconds = duration_seconds || existing.duration_seconds;
      existing.metadata_refreshed_at = new Date().toISOString();
    } else {
      mockDb.tracks.push({
        video_id,
        title,
        artist,
        album,
        thumbnail_url,
        duration_seconds,
        language,
        category,
        is_embeddable: is_embeddable ? 1 : 0,
        metadata_refreshed_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      });
    }
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('FROM tracks WHERE video_id = ?')) {
    const vid = params[0];
    const found = mockDb.tracks.filter((t) => t.video_id === vid);
    return [found as unknown as T, null];
  }

  // 11. liked_tracks
  if (norm.startsWith('INSERT INTO liked_tracks')) {
    const [user_id, video_id] = params;
    const uid = Number(user_id);
    if (!mockDb.liked_tracks.some((l) => l.user_id === uid && l.video_id === video_id)) {
      mockDb.liked_tracks.push({
        user_id: uid,
        video_id,
        liked_at: new Date().toISOString(),
      });
      saveMockDb();
    }
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.startsWith('DELETE FROM liked_tracks')) {
    const [user_id, video_id] = params;
    const uid = Number(user_id);
    mockDb.liked_tracks = mockDb.liked_tracks.filter((l) => !(l.user_id === uid && l.video_id === video_id));
    saveMockDb();
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('FROM liked_tracks l JOIN tracks t')) {
    const uid = Number(params[0]);
    const likes = mockDb.liked_tracks.filter((l) => l.user_id === uid);
    const joined = likes.map((l) => {
      const t = mockDb.tracks.find((x) => x.video_id === l.video_id) || {
        video_id: l.video_id,
        title: 'Track',
        artist: 'Artist',
        thumbnail_url: null,
      };
      return { ...t, liked_at: l.liked_at };
    });
    return [joined as unknown as T, null];
  }

  // 12. playlists
  if (norm.startsWith('INSERT INTO playlists')) {
    const id = mockDb.autoId++;
    const [user_id, name, description, cover_url, is_public] = params;
    mockDb.playlists.push({
      id,
      user_id: Number(user_id),
      name,
      description,
      cover_url,
      is_public: is_public ? 1 : 0,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
    saveMockDb();
    return [{ insertId: id, affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('SELECT id FROM playlists WHERE id = ? AND user_id = ?')) {
    const [id, uid] = params;
    const found = mockDb.playlists.filter((p) => p.id === Number(id) && p.user_id === Number(uid));
    return [found as unknown as T, null];
  }

  if (norm.includes('FROM playlists WHERE id = ? LIMIT 1')) {
    const id = Number(params[0]);
    const found = mockDb.playlists.filter((p) => p.id === id);
    return [found as unknown as T, null];
  }

  if (norm.includes('FROM playlists p')) {
    const uid = Number(params[0]);
    const userPls = mockDb.playlists.filter((p) => p.user_id === uid);
    const summary = userPls.map((p) => {
      const pts = mockDb.playlist_tracks.filter((pt) => pt.playlist_id === p.id);
      return {
        ...p,
        track_count: pts.length,
        total_seconds: 300 * pts.length,
      };
    });
    return [summary as unknown as T, null];
  }

  if (norm.startsWith('UPDATE playlists SET')) {
    const pid = Number(params[params.length - 2] || params[params.length - 1]);
    const pl = mockDb.playlists.find((x) => x.id === pid);
    if (pl) {
      if (norm.includes('name = ?')) {
        const nameVal = params.find((p, idx) => typeof p === 'string' && idx < params.length - 2);
        if (nameVal !== undefined) pl.name = nameVal;
      }
      if (norm.includes('description = ?')) {
        const descVal = params.find((p, idx) => typeof p === 'string' && idx > 0 && idx < params.length - 2);
        if (descVal !== undefined) pl.description = descVal;
      }
      pl.updated_at = new Date().toISOString();
      saveMockDb();
    }
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.startsWith('DELETE FROM playlists WHERE id = ?')) {
    const [id, uid] = params;
    const pid = Number(id);
    mockDb.playlists = mockDb.playlists.filter((p) => !(p.id === pid && p.user_id === Number(uid)));
    mockDb.playlist_tracks = mockDb.playlist_tracks.filter((pt) => pt.playlist_id !== pid);
    saveMockDb();
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  // 13. playlist_tracks
  if (norm.startsWith('INSERT INTO playlist_tracks')) {
    const [playlist_id, video_id, position] = params;
    mockDb.playlist_tracks.push({
      playlist_id: Number(playlist_id),
      video_id,
      position: Number(position),
      added_at: new Date().toISOString(),
    });
    saveMockDb();
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('UPDATE playlist_tracks SET position = ? WHERE playlist_id = ? AND video_id = ?')) {
    const [pos, pid, vid] = params;
    const pt = mockDb.playlist_tracks.find((x) => x.playlist_id === Number(pid) && x.video_id === vid);
    if (pt) {
      pt.position = Number(pos);
      saveMockDb();
    }
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('MAX(position)')) {
    const pid = Number(params[0]);
    const pts = mockDb.playlist_tracks.filter((pt) => pt.playlist_id === pid);
    const max_pos = pts.length > 0 ? Math.max(...pts.map((x) => x.position)) : 0;
    return [[{ max_pos }] as unknown as T, null];
  }

  if (norm.includes('FROM playlist_tracks pt JOIN tracks t')) {
    const pid = Number(params[0]);
    const pts = mockDb.playlist_tracks.filter((pt) => pt.playlist_id === pid).sort((a, b) => a.position - b.position);
    const joined = pts.map((pt) => {
      const t = mockDb.tracks.find((x) => x.video_id === pt.video_id) || {
        video_id: pt.video_id,
        title: 'Track',
        artist: 'Artist',
        thumbnail_url: null,
      };
      return { ...t, position: pt.position, added_at: pt.added_at };
    });
    return [joined as unknown as T, null];
  }

  if (norm.startsWith('DELETE FROM playlist_tracks')) {
    const [playlist_id, video_id] = params;
    mockDb.playlist_tracks = mockDb.playlist_tracks.filter(
      (pt) => !(pt.playlist_id === Number(playlist_id) && pt.video_id === video_id)
    );
    saveMockDb();
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  // 14. play_history & v_recently_played
  if (norm.startsWith('INSERT INTO play_history')) {
    const id = mockDb.autoId++;
    const [user_id, video_id, listened_seconds, completed, skipped, source] = params;
    mockDb.play_history.push({
      id,
      user_id: Number(user_id),
      video_id,
      played_at: new Date().toISOString(),
      listened_seconds: Number(listened_seconds),
      completed: completed ? 1 : 0,
      skipped: skipped ? 1 : 0,
      source,
    });
    saveMockDb();
    return [{ insertId: id, affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('FROM v_recently_played r JOIN tracks t')) {
    const uid = Number(params[0]);
    const userHistory = mockDb.play_history.filter((h) => h.user_id === uid);
    const trackMap = new Map<string, any>();
    userHistory.forEach((h) => {
      const existing = trackMap.get(h.video_id);
      if (!existing || new Date(h.played_at) > new Date(existing.last_played_at)) {
        const t = mockDb.tracks.find((x) => x.video_id === h.video_id) || {
          video_id: h.video_id,
          title: 'Track',
          artist: 'Artist',
          thumbnail_url: null,
        };
        trackMap.set(h.video_id, { ...t, last_played_at: h.played_at, play_count: 1 });
      }
    });
    const result = Array.from(trackMap.values());
    return [result as unknown as T, null];
  }

  // 15. lyrics_offsets
  if (norm.startsWith('INSERT INTO lyrics_offsets')) {
    const [user_id, video_id, offset_ms] = params;
    const uid = Number(user_id);
    const existing = mockDb.lyrics_offsets.find((o) => o.user_id === uid && o.video_id === video_id);
    if (existing) {
      existing.offset_ms = Number(offset_ms);
      existing.updated_at = new Date().toISOString();
    } else {
      mockDb.lyrics_offsets.push({
        user_id: uid,
        video_id,
        offset_ms: Number(offset_ms),
        updated_at: new Date().toISOString(),
      });
    }
    saveMockDb();
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('FROM lyrics_offsets WHERE user_id = ?')) {
    const uid = Number(params[0]);
    const found = mockDb.lyrics_offsets.filter((o) => o.user_id === uid);
    return [found as unknown as T, null];
  }

  // 16. user_settings
  if (norm.startsWith('INSERT INTO user_settings')) {
    const [user_id, langs, cover, settings] = params;
    const uid = Number(user_id);
    const existing = mockDb.user_settings.find((s) => s.user_id === uid);
    if (existing) {
      if (langs) existing.music_languages = langs;
      existing.cover_animation = cover;
      if (settings) existing.settings = settings;
    } else {
      mockDb.user_settings.push({
        user_id: uid,
        music_languages: langs,
        cover_animation: cover,
        settings,
      });
    }
    saveMockDb();
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('FROM user_settings WHERE user_id = ?')) {
    const uid = Number(params[0]);
    const found = mockDb.user_settings.filter((s) => s.user_id === uid);
    return [found as unknown as T, null];
  }

  // 17. recent_searches
  if (norm.startsWith('INSERT INTO recent_searches')) {
    const [user_id, scope, queryText] = params;
    const uid = Number(user_id);
    const existing = mockDb.recent_searches.find((s) => s.user_id === uid && s.scope === scope && s.query === queryText);
    if (existing) {
      existing.searched_at = new Date().toISOString();
    } else {
      mockDb.recent_searches.push({
        id: mockDb.autoId++,
        user_id: uid,
        scope,
        query: queryText,
        searched_at: new Date().toISOString(),
      });
    }
    saveMockDb();
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('FROM recent_searches WHERE user_id = ?')) {
    const uid = Number(params[0]);
    const found = mockDb.recent_searches.filter((s) => s.user_id === uid);
    return [found as unknown as T, null];
  }

  // 18. watchlist
  if (norm.startsWith('INSERT INTO watchlist') || norm.startsWith('INSERT IGNORE INTO watchlist')) {
    const [user_id, tmdb_id, media_type, title, poster_path, backdrop_path, vote_average, release_year] = params;
    const uid = Number(user_id);
    const tid = Number(tmdb_id);
    const mtype = String(media_type || 'movie');
    const existing = mockDb.watchlist.find((w) => w.user_id === uid && w.tmdb_id === tid && w.media_type === mtype);
    if (!existing) {
      mockDb.watchlist.push({
        id: mockDb.autoId++,
        user_id: uid,
        tmdb_id: tid,
        media_type: mtype,
        title: title || '',
        poster_path: poster_path || null,
        backdrop_path: backdrop_path || null,
        vote_average: Number(vote_average || 0),
        release_year: release_year || '',
        added_at: new Date().toISOString(),
      });
      saveMockDb();
    }
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.startsWith('DELETE FROM watchlist WHERE user_id = ? AND tmdb_id = ? AND media_type = ?')) {
    const [user_id, tmdb_id, media_type] = params;
    const uid = Number(user_id);
    const tid = Number(tmdb_id);
    const mtype = String(media_type);
    const idx = mockDb.watchlist.findIndex((w) => w.user_id === uid && w.tmdb_id === tid && w.media_type === mtype);
    if (idx !== -1) {
      mockDb.watchlist.splice(idx, 1);
      saveMockDb();
    }
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('FROM watchlist WHERE user_id = ?')) {
    const uid = Number(params[0]);
    let items = mockDb.watchlist.filter((w) => w.user_id === uid);
    if (params.length > 1 && typeof params[1] === 'string') {
      items = items.filter((w) => w.media_type === params[1]);
    }
    return [items as unknown as T, null];
  }

  // 19. watch_progress
  if (norm.startsWith('INSERT INTO watch_progress')) {
    const [user_id, tmdb_id, media_type, season, episode, position_seconds, duration_seconds, title, poster_path] = params;
    const uid = Number(user_id);
    const tid = Number(tmdb_id);
    const mtype = String(media_type || 'movie');
    const s = season !== undefined && season !== null ? Number(season) : null;
    const ep = episode !== undefined && episode !== null ? Number(episode) : null;
    const pos = Number(position_seconds || 0);
    const dur = Number(duration_seconds || 0);

    const existing = mockDb.watch_progress.find(
      (p) => p.user_id === uid && p.tmdb_id === tid && p.media_type === mtype && p.season === s && p.episode === ep
    );
    if (existing) {
      existing.position_seconds = pos;
      existing.duration_seconds = dur;
      if (title) existing.title = title;
      if (poster_path) existing.poster_path = poster_path;
      existing.updated_at = new Date().toISOString();
    } else {
      mockDb.watch_progress.push({
        id: mockDb.autoId++,
        user_id: uid,
        tmdb_id: tid,
        media_type: mtype,
        season: s,
        episode: ep,
        position_seconds: pos,
        duration_seconds: dur,
        title: title || '',
        poster_path: poster_path || null,
        updated_at: new Date().toISOString(),
      });
    }
    saveMockDb();
    return [{ affectedRows: 1 } as unknown as T, null];
  }

  if (norm.includes('FROM watch_progress WHERE user_id = ? AND tmdb_id = ? AND media_type = ?')) {
    const [user_id, tmdb_id, media_type] = params;
    const uid = Number(user_id);
    const tid = Number(tmdb_id);
    const mtype = String(media_type);
    const found = mockDb.watch_progress.filter((p) => p.user_id === uid && p.tmdb_id === tid && p.media_type === mtype);
    return [found as unknown as T, null];
  }

  if (norm.includes('FROM watch_progress WHERE user_id = ?')) {
    const uid = Number(params[0]);
    let items = mockDb.watch_progress.filter((p) => p.user_id === uid);
    if (params.length > 1 && typeof params[1] === 'string') {
      items = items.filter((p) => p.media_type === params[1]);
    }
    items.sort((a, b) => new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime());
    return [items as unknown as T, null];
  }

  // 20. content_sources
  if (norm.includes('FROM content_sources WHERE tmdb_id = ? AND media_type = ?')) {
    const [tmdb_id, media_type] = params;
    const tid = Number(tmdb_id);
    const mtype = String(media_type);
    const found = mockDb.content_sources.filter((c) => c.tmdb_id === tid && c.media_type === mtype);
    return [found as unknown as T, null];
  }

  if (norm.includes('FROM content_sources WHERE tmdb_id = ?')) {
    const tid = Number(params[0]);
    const found = mockDb.content_sources.filter((c) => c.tmdb_id === tid);
    return [found as unknown as T, null];
  }

  return [[] as unknown as T, null];
}

/**
 * Run operations inside a managed MySQL transaction
 */
export async function withTransaction<T>(callback: (connection: PoolConnection) => Promise<T>): Promise<T> {
  if (isUsingMock) {
    const mockConn = {
      query: (sql: string, params: any[]) => runMockQuery(sql, params),
    } as any;
    return callback(mockConn);
  }

  try {
    const p = getPool();
    const connection = await p.getConnection();
    try {
      await connection.beginTransaction();
      const result = await callback(connection);
      await connection.commit();
      return result;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  } catch (err: any) {
    const isConnError =
      err.code === 'ECONNREFUSED' ||
      err.code === 'ER_BAD_DB_ERROR' ||
      err.code === 'ER_ACCESS_DENIED_ERROR' ||
      err.code === 'ENOTFOUND' ||
      err.code === 'ETIMEDOUT' ||
      String(err.message || '').includes('ECONNREFUSED');

    if (isConnError && (config.allowMemoryDb || config.nodeEnv === 'test')) {
      isUsingMock = true;
      const mockConn = {
        query: (sql: string, params: any[]) => runMockQuery(sql, params),
      } as any;
      return callback(mockConn);
    }
    throw err;
  }
}
