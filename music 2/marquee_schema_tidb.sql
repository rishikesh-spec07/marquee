-- MARQUEE music app: MySQL 8 schema
-- Accounts, liked songs, playlists (with songs), recently played, and per-user extras.
-- Run:  mysql -u root -p < marquee_schema.sql

-- ---------------------------------------------------------------
-- 1. Accounts
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                 BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  email              VARCHAR(255)    NOT NULL,            -- store lowercase
  username           VARCHAR(50)     NOT NULL,
  display_name       VARCHAR(100)    NULL,
  password_hash      VARCHAR(255)    NOT NULL,            -- argon2id/bcrypt hash ONLY, never the password
  avatar_url         VARCHAR(500)    NULL,
  email_verified_at  DATETIME        NULL,
  is_active          TINYINT(1)      NOT NULL DEFAULT 1,
  last_login_at      DATETIME        NULL,
  created_at         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at         DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64)        NOT NULL,                   -- SHA-256 of the token, never the raw token
  user_agent  VARCHAR(255)    NULL,
  ip_address  VARCHAR(45)     NULL,
  expires_at  DATETIME        NOT NULL,
  revoked_at  DATETIME        NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_refresh_token_hash (token_hash),
  KEY idx_refresh_user (user_id),
  CONSTRAINT fk_refresh_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id     BIGINT UNSIGNED NOT NULL,
  token_hash  CHAR(64)        NOT NULL,
  expires_at  DATETIME        NOT NULL,
  used_at     DATETIME        NULL,
  created_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_reset_token_hash (token_hash),
  KEY idx_reset_user (user_id),
  CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------
-- 2. Track cache (one row per YouTube video, shared by all users)
--    Update rows in place; do not delete tracks that users reference.
--    Refresh metadata regularly (see metadata_refreshed_at) to follow YouTube API terms.
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS tracks (
  video_id              VARCHAR(20)      NOT NULL,         -- YouTube video ID
  title                 VARCHAR(300)     NOT NULL,
  artist                VARCHAR(255)     NOT NULL,
  album                 VARCHAR(255)     NULL,
  thumbnail_url         VARCHAR(500)     NULL,
  duration_seconds      INT UNSIGNED     NULL,
  language              VARCHAR(20)      NULL,             -- hi, en, pa, ...
  category              VARCHAR(30)      NULL,             -- music, movies, animation
  is_embeddable         TINYINT(1)       NULL,
  unavailable_at        DATETIME         NULL,             -- set when playback errors (101/150/153)
  metadata_refreshed_at DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at            DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (video_id),
  KEY idx_tracks_artist (artist),
  KEY idx_tracks_language (language)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------
-- 3. Liked songs
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS liked_tracks (
  user_id   BIGINT UNSIGNED NOT NULL,
  video_id  VARCHAR(20)     NOT NULL,
  liked_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, video_id),
  KEY idx_liked_user_time (user_id, liked_at),
  CONSTRAINT fk_liked_user  FOREIGN KEY (user_id)  REFERENCES users (id)        ON DELETE CASCADE,
  CONSTRAINT fk_liked_track FOREIGN KEY (video_id) REFERENCES tracks (video_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ---------------------------------------------------------------
-- 4. Playlists and their songs
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS playlists (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      BIGINT UNSIGNED NOT NULL,
  name         VARCHAR(120)    NOT NULL,
  description  VARCHAR(500)    NULL,
  cover_url    VARCHAR(500)    NULL,                       -- NULL = build a collage from the first 4 tracks
  is_public    TINYINT(1)      NOT NULL DEFAULT 0,
  created_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_playlists_user (user_id, updated_at),
  CONSTRAINT fk_playlists_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS playlist_tracks (
  playlist_id  BIGINT UNSIGNED NOT NULL,
  video_id     VARCHAR(20)     NOT NULL,
  position     INT UNSIGNED    NOT NULL,                   -- 1, 2, 3 ... used for drag-to-reorder
  added_at     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (playlist_id, video_id),
  KEY idx_pt_order (playlist_id, position),
  CONSTRAINT fk_pt_playlist FOREIGN KEY (playlist_id) REFERENCES playlists (id)   ON DELETE CASCADE,
  CONSTRAINT fk_pt_track    FOREIGN KEY (video_id)    REFERENCES tracks (video_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ---------------------------------------------------------------
-- 5. Recently played (one row per play event)
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS play_history (
  id                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id           BIGINT UNSIGNED NOT NULL,
  video_id          VARCHAR(20)     NOT NULL,
  played_at         DATETIME(3)     NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  listened_seconds  INT UNSIGNED    NOT NULL DEFAULT 0,
  completed         TINYINT(1)      NOT NULL DEFAULT 0,
  skipped           TINYINT(1)      NOT NULL DEFAULT 0,    -- skipped before 30 s
  source            ENUM('home','search','playlist','liked','radio','queue','other') NOT NULL DEFAULT 'other',
  PRIMARY KEY (id),
  KEY idx_history_user_time  (user_id, played_at),
  KEY idx_history_user_track (user_id, video_id, played_at),
  CONSTRAINT fk_history_user  FOREIGN KEY (user_id)  REFERENCES users (id)        ON DELETE CASCADE,
  CONSTRAINT fk_history_track FOREIGN KEY (video_id) REFERENCES tracks (video_id) ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ---------------------------------------------------------------
-- 6. Per-user extras
-- ---------------------------------------------------------------
CREATE TABLE IF NOT EXISTS lyrics_offsets (
  user_id    BIGINT UNSIGNED NOT NULL,
  video_id   VARCHAR(20)     NOT NULL,
  offset_ms  INT             NOT NULL DEFAULT 0,           -- the "Align lyrics" result
  updated_at DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, video_id),
  CONSTRAINT fk_lo_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS recent_searches (
  id           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id      BIGINT UNSIGNED NOT NULL,
  scope        ENUM('global','movies','animation') NOT NULL DEFAULT 'global',
  query        VARCHAR(200)    NOT NULL,
  searched_at  DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_recent_search (user_id, scope, query),     -- upsert and refresh searched_at
  KEY idx_recent_user_time (user_id, scope, searched_at),
  CONSTRAINT fk_rs_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_settings (
  user_id          BIGINT UNSIGNED NOT NULL,
  music_languages  JSON            NULL,                   -- e.g. ["hi","en","pa"]
  cover_animation  TINYINT(1)      NOT NULL DEFAULT 1,
  settings         JSON            NULL,                   -- anything else
  updated_at       DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_us_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------
-- 7. Views
-- ---------------------------------------------------------------
CREATE OR REPLACE VIEW v_recently_played AS
SELECT h.user_id,
       h.video_id,
       MAX(h.played_at) AS last_played_at,
       COUNT(*)         AS play_count
FROM play_history h
GROUP BY h.user_id, h.video_id;

CREATE OR REPLACE VIEW v_playlist_summary AS
SELECT p.id AS playlist_id, p.user_id, p.name, p.description, p.cover_url, p.updated_at,
       COUNT(pt.video_id)               AS track_count,
       COALESCE(SUM(t.duration_seconds), 0) AS total_seconds
FROM playlists p
LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
LEFT JOIN tracks t           ON t.video_id = pt.video_id
GROUP BY p.id, p.user_id, p.name, p.description, p.cover_url, p.updated_at;

-- ---------------------------------------------------------------
-- 8. Queries the app needs after login (use parameters, never string concatenation)
-- ---------------------------------------------------------------
-- Recently played (distinct tracks, newest first), 30 items:
--   SELECT t.*, r.last_played_at
--   FROM v_recently_played r JOIN tracks t ON t.video_id = r.video_id
--   WHERE r.user_id = ? ORDER BY r.last_played_at DESC LIMIT 30;
--
-- Liked songs, newest first:
--   SELECT t.*, l.liked_at FROM liked_tracks l JOIN tracks t ON t.video_id = l.video_id
--   WHERE l.user_id = ? ORDER BY l.liked_at DESC;
--
-- Playlists with counts (for the Library list):
--   SELECT * FROM v_playlist_summary WHERE user_id = ? ORDER BY updated_at DESC;
--
-- Songs inside one playlist (check that the playlist belongs to the user first):
--   SELECT t.*, pt.position FROM playlist_tracks pt JOIN tracks t ON t.video_id = pt.video_id
--   WHERE pt.playlist_id = ? ORDER BY pt.position;
--
-- First four covers for a playlist preview collage:
--   SELECT t.thumbnail_url FROM playlist_tracks pt JOIN tracks t ON t.video_id = pt.video_id
--   WHERE pt.playlist_id = ? ORDER BY pt.position LIMIT 4;

-- ============================================================================
-- Migration 003: Movies & Animation Extensions (TMDB, Watchlist, Legal Sources)
-- ============================================================================

CREATE TABLE IF NOT EXISTS watchlist (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  tmdb_id INT NOT NULL,
  media_type VARCHAR(20) NOT NULL DEFAULT 'movie',
  title VARCHAR(255) DEFAULT '',
  poster_path VARCHAR(255) DEFAULT NULL,
  backdrop_path VARCHAR(255) DEFAULT NULL,
  vote_average DECIMAL(3, 1) DEFAULT 0.0,
  release_year VARCHAR(10) DEFAULT '',
  added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_user_tmdb (user_id, tmdb_id, media_type),
  INDEX idx_user_added (user_id, added_at DESC),
  CONSTRAINT fk_watchlist_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS watch_progress (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  tmdb_id INT NOT NULL,
  media_type VARCHAR(20) NOT NULL DEFAULT 'movie',
  title VARCHAR(255) DEFAULT '',
  poster_path VARCHAR(255) DEFAULT NULL,
  season INT DEFAULT NULL,
  episode INT DEFAULT NULL,
  position_seconds INT NOT NULL DEFAULT 0,
  duration_seconds INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_user_progress (user_id, tmdb_id, media_type, season, episode),
  INDEX idx_user_updated (user_id, updated_at DESC),
  CONSTRAINT fk_progress_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS content_sources (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tmdb_id INT NOT NULL,
  media_type VARCHAR(20) NOT NULL DEFAULT 'movie',
  kind ENUM('licensed_file', 'internet_archive', 'youtube') NOT NULL,
  source_ref TEXT NOT NULL,
  quality VARCHAR(50) DEFAULT '1080p',
  language VARCHAR(20) DEFAULT 'en',
  license_note TEXT DEFAULT NULL,
  verified_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tmdb_media (tmdb_id, media_type, kind)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

