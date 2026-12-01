-- ============================================================================
-- Migration 003: Movies & Animation Extensions (TMDB, Watchlist, Legal Sources)
-- ============================================================================

-- 1. Watchlist (Account-scoped bookmarking for movies, animation & TV series)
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

-- 2. Watch Progress (Resume position tracking per user/title/episode)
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

-- 3. Content Sources (Verified legal playback adapters: licensed files, Internet Archive, YouTube)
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

-- Seed initial sample verified legal content sources
INSERT IGNORE INTO content_sources (tmdb_id, media_type, kind, source_ref, quality, language, license_note)
VALUES
  -- Night of the Living Dead (1968) - Public Domain (Internet Archive)
  (10331, 'movie', 'internet_archive', 'https://archive.org/download/night_of_the_living_dead_1968/night_of_the_living_dead_1968_512kb.mp4', '1080p', 'en', 'Public Domain - US copyright notice omission (Internet Archive item: night_of_the_living_dead_1968)'),
  -- Charade (1963) - Public Domain (Internet Archive)
  (4808, 'movie', 'internet_archive', 'https://archive.org/download/Charade1963/Charade.ia.mp4', '1080p', 'en', 'Public Domain - Failed copyright renewal 1991 (Internet Archive item: Charade1963)'),
  -- Big Buck Bunny (Open Source Animation - Blender Foundation)
  (10378, 'movie', 'licensed_file', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4', '1080p', 'en', 'Creative Commons Attribution 3.0 (Blender Foundation / Peach Open Movie Project)'),
  -- Sintel (Open Source Animation - Blender Foundation)
  (45745, 'movie', 'licensed_file', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4', '1080p', 'en', 'Creative Commons Attribution 3.0 (Blender Foundation / Durian Open Movie Project)'),
  -- Tears of Steel (Open Source Sci-Fi - Blender Foundation)
  (129202, 'movie', 'licensed_file', 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4', '1080p', 'en', 'Creative Commons Attribution 3.0 (Blender Foundation / Mango Open Movie Project)');

