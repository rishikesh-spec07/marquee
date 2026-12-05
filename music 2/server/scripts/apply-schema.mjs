import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverDir = path.resolve(__dirname, '..');
const rootDir = path.resolve(serverDir, '..');

dotenv.config({ path: path.join(serverDir, '.env') });

const DB_HOST = process.env.DB_HOST;
const DB_PORT = Number(process.env.DB_PORT || 3306);
const DB_USER = process.env.DB_USER;
const DB_PASSWORD = process.env.DB_PASSWORD;
const DB_NAME = process.env.DB_NAME || 'marquee';
const DB_SSL = String(process.env.DB_SSL || '').toLowerCase() === 'true';

if (!DB_HOST || !DB_USER || !DB_PASSWORD) {
  console.error('Missing required DB_HOST, DB_USER, or DB_PASSWORD in server/.env');
  process.exit(1);
}

const tidbSchemaPath = path.join(rootDir, 'marquee_schema_tidb.sql');
const origSchemaPath = path.join(rootDir, 'marquee_schema.sql');
const schemaPath = fs.existsSync(tidbSchemaPath) ? tidbSchemaPath : origSchemaPath;

if (!fs.existsSync(schemaPath)) {
  console.error(`Schema file not found at ${tidbSchemaPath} or ${origSchemaPath}`);
  process.exit(1);
}

console.log(`Using schema file: ${path.basename(schemaPath)}`);
console.log(`Connecting to ${DB_HOST}:${DB_PORT} (db: ${DB_NAME}, ssl: ${DB_SSL}) as ${DB_USER}...`);

let sql = fs.readFileSync(schemaPath, 'utf8');

const MOVIE_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS watchlist (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  tmdb_id BIGINT UNSIGNED NOT NULL,
  media_type VARCHAR(16) NOT NULL DEFAULT 'movie',
  title VARCHAR(255) NOT NULL,
  poster_path VARCHAR(500) NULL,
  vote_average DECIMAL(3,1) NULL,
  release_date VARCHAR(32) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_watchlist_user_item (user_id, tmdb_id, media_type),
  KEY idx_watchlist_user_created (user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS watch_progress (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  tmdb_id BIGINT UNSIGNED NOT NULL,
  media_type VARCHAR(16) NOT NULL DEFAULT 'movie',
  title VARCHAR(255) NOT NULL,
  poster_path VARCHAR(500) NULL,
  backdrop_path VARCHAR(500) NULL,
  season_number INT UNSIGNED NULL,
  episode_number INT UNSIGNED NULL,
  progress_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  duration_seconds INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_watch_progress_user_item (user_id, tmdb_id, media_type),
  KEY idx_watch_progress_user_updated (user_id, updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS content_sources (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  tmdb_id BIGINT UNSIGNED NOT NULL,
  media_type VARCHAR(16) NOT NULL DEFAULT 'movie',
  title VARCHAR(255) NULL,
  stream_url TEXT NOT NULL,
  quality VARCHAR(32) NULL,
  language VARCHAR(32) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY idx_content_sources_tmdb (tmdb_id, media_type, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
`;

if (!/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?`?watchlist`?/i.test(sql)) {
  sql += '\n' + MOVIE_TABLES_SQL;
}

// Strip single-line comments and CREATE DATABASE / USE lines
const cleanedLines = sql
  .split(/\r?\n/)
  .filter((line) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('--')) return false;
    if (/^CREATE\s+DATABASE\b/i.test(trimmed)) return false;
    if (/^USE\s+/i.test(trimmed)) return false;
    return true;
  });

const statements = cleanedLines
  .join('\n')
  .split(';')
  .map((s) => s.trim())
  .filter((s) => s.length > 0);

function getStatementName(stmt) {
  const m = stmt.match(/^(CREATE\s+(?:OR\s+REPLACE\s+)?(?:TABLE|VIEW|INDEX)|ALTER\s+TABLE|DROP\s+\w+)\s+(?:IF\s+NOT\s+EXISTS\s+)?`?([a-zA-Z0-9_]+)`?/i);
  if (m) return `${m[1].toUpperCase()} ${m[2]}`;
  return stmt.slice(0, 60).replace(/\s+/g, ' ');
}

const connection = await mysql.createConnection({
  host: DB_HOST,
  port: DB_PORT,
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  ...(DB_SSL ? { ssl: { minVersion: 'TLSv1.2', rejectUnauthorized: true } } : {}),
});

try {
  console.log(`Executing ${statements.length} statements...`);
  for (const stmt of statements) {
    const name = getStatementName(stmt);
    try {
      await connection.query(stmt);
      console.log(`OK: ${name}`);
    } catch (err) {
      const msg = String(err?.message || err);
      if (
        err?.code === 'ER_TABLE_EXISTS_ERROR' ||
        err?.errno === 1050 ||
        err?.code === 'ER_DUP_KEYNAME' ||
        err?.errno === 1061 ||
        /already exists/i.test(msg)
      ) {
        console.log(`NOTE (already exists, continuing): ${name}`);
        continue;
      }
      console.error(`ERROR on statement [${name}]: ${msg}`);
      process.exitCode = 1;
      break;
    }
  }

  if (!process.exitCode) {
    const [rows] = await connection.query('SHOW FULL TABLES');
    console.log('\nSHOW FULL TABLES:');
    const found = new Set();
    for (const row of rows) {
      const vals = Object.values(row);
      const tableName = String(vals[0]);
      const tableType = String(vals[1] || '');
      found.add(tableName);
      console.log(`  - ${tableName} (${tableType})`);
    }

    const expected = [
      'users',
      'refresh_tokens',
      'password_reset_tokens',
      'tracks',
      'liked_tracks',
      'playlists',
      'playlist_tracks',
      'play_history',
      'lyrics_offsets',
      'recent_searches',
      'user_settings',
      'watchlist',
      'watch_progress',
      'content_sources',
      'v_recently_played',
      'v_playlist_summary',
    ];

    const missing = expected.filter((t) => !found.has(t));
    if (missing.length > 0) {
      console.error(`\nMISSING expected tables/views: ${missing.join(', ')}`);
      process.exitCode = 1;
    } else {
      console.log(`\nCONFIRMED: All ${expected.length} expected tables and views exist.`);
    }
  }
} finally {
  await connection.end();
}
