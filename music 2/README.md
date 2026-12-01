# MARQUEE — Music, Movies & Animation Platform

MARQUEE is a high-performance web platform combining streaming music, cinema discovery, and animation with a glassmorphic VisionOS-inspired desktop design and native-feeling mobile experience.

---

## ⚖️ Legal & TMDB Compliance Rules

### 1. TMDB API Terms of Use
- **Non-Commercial Use**: TMDB's free API tier is strictly for **non-commercial** personal and educational projects. Commercial use or monetization of this application requires a direct commercial license from [The Movie Database (TMDB)](https://www.themoviedb.org/).
- **Metadata Only**: TMDB provides metadata, artwork, and promotional trailers only. It does **not** host, provide, or stream video content.
- **Strictly Legal Playback**: This application strictly adheres to copyright and intellectual property standards. It **never** scrapes third-party streaming embeds, torrents, or unauthorized M3U8 streams.
- **Attribution**:
  - TMDB: *"This product uses the TMDB API but is not endorsed or certified by TMDB."* (Displayed alongside the official TMDB logo in the footer and detail views).
  - JustWatch: *"Data provided by JustWatch"* (Displayed wherever streaming provider availability is rendered).

---

## 🎬 Legal Playback Architecture

When a user selects a title to watch, the backend/client resolver (`src/services/playbackResolver.ts`) queries for legal sources in strict order of precedence:

1. **`licensed_file` (First Priority)**:
   - Self-hosted or licensed HLS (`.m3u8`) and MP4 video streams stored in the `content_sources` table.
   - Played using high-performance `hls.js` with quality selection, subtitles (WebVTT), and audio track switching.
2. **`internet_archive` (Public Domain & Open Licenses)**:
   - Classic public-domain and openly licensed films verified via the Internet Archive API (`mediatype:movies`).
   - Plays direct MP4/OGV files with legal license attribution notes displayed in the player.
3. **`youtube` (Verified Studio Channels)**:
   - Official full movies uploaded by authorized channels on the verified allowlist (`src/config/verifiedMovieChannels.ts`).
   - Verified for duration match and embeddability, playing through the YouTube IFrame API.
4. **No Playable Source Fallback**:
   - The "Watch" button automatically transforms into **"Where to watch"**, deep-linking the user to official streaming providers (Netflix, Prime Video, Disney+, etc.) via JustWatch data, plus an option to watch the official YouTube trailer.

---

## 🛠️ Required Configuration

### 1. TMDB API Credentials (Backend)
Configure in `server/.env`:
```env
# TMDB API Read Access Token (v4 Bearer Token) or API Key (v3)
TMDB_API_READ_TOKEN=your_v4_bearer_token_here
TMDB_API_KEY=your_v3_api_key_here
```
> **Security Note**: The TMDB key is kept strictly on the backend API server (`/api/tmdb/*`) and is never bundled or exposed in frontend code.

### 2. Verified YouTube Studio Channel Allowlist
Authorized full-movie YouTube channels are configured in `vite-project/src/config/verifiedMovieChannels.ts`:
```typescript
export const VERIFIED_MOVIE_CHANNELS: VerifiedChannel[] = [
  { id: 'UCqvdjX2xV-8xQ8Xn3pP8v9g', name: 'Public Domain Movies' },
  { id: 'UCn8zNIfYAQNdrFRrr8oibKw', name: 'PizzaFLIX' },
  { id: 'UCtOca_0a12_H9qE5oG1xR2Q', name: 'Feature Film' },
  { id: 'UCoxA_QW9g_D2zE63h0d5GfA', name: 'Ultra Movie Parlour' },
  { id: 'UCwZZ98bV1hL4rU0V6d4Xk8Q', name: 'Shemaroo Movies' },
  { id: 'UCbTLwN10NoCU4WDz_3G66kA', name: 'YRF' },
  { id: 'UC56gTxNs4f9xZ1PAi95J6wQ', name: 'Goldmines Telefilms' },
];
```

### 3. Adding Your Own Licensed Content
Add records to the `content_sources` database table:
```sql
INSERT INTO content_sources (tmdb_id, media_type, kind, source_ref, quality, language, license_note, verified_at)
VALUES (
  105, 
  'movie', 
  'licensed_file', 
  'https://cdn.example.com/videos/back-to-the-future/master.m3u8', 
  '1080p', 
  'en', 
  'Licensed from Studio Distribution Rights 2026', 
  NOW()
);
```

---

## 🗄️ Database Additions (MySQL)

Migration file: `server/scripts/migrations/003_movies_animation.sql`

```sql
-- Watchlist for Movies and TV/Animation
CREATE TABLE IF NOT EXISTS watchlist (
  user_id VARCHAR(64) NOT NULL,
  tmdb_id INT NOT NULL,
  media_type ENUM('movie', 'tv') NOT NULL,
  added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, tmdb_id, media_type)
);

-- Watch Progress for resume functionality
CREATE TABLE IF NOT EXISTS watch_progress (
  user_id VARCHAR(64) NOT NULL,
  tmdb_id INT NOT NULL,
  media_type ENUM('movie', 'tv') NOT NULL,
  season INT DEFAULT NULL,
  episode INT DEFAULT NULL,
  position_seconds INT NOT NULL DEFAULT 0,
  duration_seconds INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_watch_entry (user_id, tmdb_id, media_type, season, episode)
);

-- Legal Content Sources
CREATE TABLE IF NOT EXISTS content_sources (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tmdb_id INT NOT NULL,
  media_type ENUM('movie', 'tv') NOT NULL,
  kind ENUM('licensed_file', 'internet_archive', 'youtube') NOT NULL,
  source_ref TEXT NOT NULL,
  quality VARCHAR(32) DEFAULT NULL,
  language VARCHAR(16) DEFAULT 'en',
  license_note TEXT DEFAULT NULL,
  verified_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

---

## 🔌 API Endpoints Added

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/tmdb/*` | Whitelisted, rate-limited proxy with multi-tier caching (Lists 6h, Details 24h, Config 7d) |
| `GET` | `/api/watchlist` | Get user watchlist (supports `media_type` filtering) |
| `POST` | `/api/watchlist` | Add title to user watchlist |
| `DELETE` | `/api/watchlist` | Remove title from user watchlist |
| `GET` | `/api/progress` | Get user resume progress records |
| `PUT` | `/api/progress` | Upsert progress timestamp and duration |
| `GET` | `/api/content-sources/:id` | Resolve legal playback sources for a TMDB title |
| `GET/HEAD` | `/api/movies/stream` | Native HTTP 206 Partial Content video streaming proxy supporting Range requests and multi-device playback |

---

## 📱 Mobile & Desktop Isolation Design Rules

All styles strictly obey viewport isolation:
- **Mobile (`@media (max-width: 767px)`)**: Controlled via Tailwind `max-md:` modifiers or dedicated mobile containers (`#mobile-app-shell`, `#mobile-app-header`, bottom navigation, floating mini-player).
- **Desktop (`min-width: 768px`)**: Controlled via Tailwind `md:` modifiers or dedicated desktop VisionOS containers (`#desktop-vision-shell`, left rail navigation, top floating header).
- **Shared Base**: Layouts, player logic, and data services are modularly shared without side-effects between platforms.

