# MARQUEE — VisionOS Glass Music, Movies & Animation Platform

MARQUEE is a full-stack spatial-glass media platform featuring a **Glass Retina + Dynamic Running Color Gradient** music player with synced lyrics, **Movies & Animation** hubs powered by a server-side TMDB proxy, multi-server cinema streaming, account sync (MySQL + JWT/refresh token rotation), and a **Capacitor Android** mobile app.

---

## Screenshots

| Music (Desktop Glass Retina) | Music (Mobile) |
|---|---|
| ![Music Glass Retina Desktop](docs/music-glass-retina-desktop.png) | ![Music Glass Retina Mobile](docs/music-glass-retina-mobile.png) |

| Movies Hub | Animation Hub |
|---|---|
| ![Movies Hub Desktop](docs/movies-hub-desktop.png) | ![Animation Hub Desktop](docs/animation-hub-desktop.png) |

---

## Features

- **Music Experience:** Dynamic artwork-extracted harmonic gradients beneath a frosted Glass Retina optical surface, synced LRC lyrics with offset controls, continuous radio queue, equalizer presets, and Media Session controls.
- **Movies & Animation Hubs:** Hero spotlight, scroll-snap shelves (Trending, Popular, Top Rated, Bollywood/Hindi, Regional, Hollywood, Anime, Family Animation), scoped search, season/episode browser, Watchlist ("My List"), and Continue Watching sync.
- **Multi-Server Cinema Player:** Supports licensed HLS/MP4 files, Internet Archive public-domain titles, official YouTube trailers, and Servers 1–6 switching.
- **Secure Backend Proxy:** Express + TypeScript + MySQL 8 backend with server-side TMDB (`/api/tmdb/*`) and YouTube (`/api/youtube/*`) proxies, rate limiting, bcrypt + SHA-256 refresh token rotation, and native Android `X-Client: native` token support.
- **Android App (Capacitor):** Native Android shell (`com.marquee.app`) with adaptive icon, dark splash screen, hardware back-button navigation, HTTPS-only cleartext protection, and secure refresh token storage.

---

## Project Structure

```text
.
├── music 2/
│   ├── marquee_schema.sql              # Core MySQL 8 schema
│   ├── server/                         # Express + TypeScript API server
│   │   ├── .env.example                # Backend environment template
│   │   ├── scripts/migrations/         # SQL migrations (003_movies_animation.sql)
│   │   └── src/                        # Routes, auth, TMDB/YouTube proxies
│   └── vite-project/                   # React + Vite + Tailwind + Capacitor app
│       ├── .env.example                # Frontend environment template
│       ├── capacitor.config.ts         # Capacitor configuration (com.marquee.app)
│       ├── android/                    # Native Android Gradle project
│       └── src/                        # Components, store, services
├── docs/                               # README screenshots
└── .github/workflows/android.yml       # CI workflow for Debug APK
```

---

## Setup (Backend, MySQL & Frontend)

### 1. MySQL 8 Database
Create the `marquee` database and apply the schema and migration:
```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS marquee CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
mysql -u root -p marquee < "music 2/marquee_schema.sql"
mysql -u root -p marquee < "music 2/server/scripts/migrations/003_movies_animation.sql"
```

### 2. Backend (`music 2/server`)
```bash
cd "music 2/server"
npm install
cp .env.example .env
npm run generate-secrets   # Paste generated JWT_SECRET & REFRESH_TOKEN_SECRET into .env
npm run dev                # Starts API server on port 5001
```

### 3. Frontend (`music 2/vite-project`)
```bash
cd "music 2/vite-project"
npm install
cp .env.example .env       # Set VITE_API_BASE_URL for production/APK builds (leave empty for local Vite proxy)
npm run dev                # Starts Vite dev server on port 5173
```

---

## Environment Variables

### Backend (`music 2/server/.env.example`)
| Variable | Description |
|---|---|
| `PORT` | API server port (default `5001`) |
| `NODE_ENV` | `development` or `production` |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | MySQL 8 connection settings |
| `ALLOW_MEMORY_DB` | `true` for offline in-memory fallback without MySQL |
| `JWT_SECRET`, `REFRESH_TOKEN_SECRET` | 32+ char random secrets (`npm run generate-secrets`) |
| `ALLOWED_ORIGINS` | Comma-separated exact CORS origins (no wildcards) |
| `TUNNEL_URL` | Optional Cloudflare Tunnel exact origin |
| `COOKIE_SECURE` | `true` in production / HTTPS |
| `YOUTUBE_API_KEY` | Server-side YouTube Data API v3 key for `/api/youtube/*` |
| `TMDB_API_KEY`, `TMDB_API_READ_TOKEN` | Server-side TMDB credentials for `/api/tmdb/*` |

### Frontend (`music 2/vite-project/.env.example`)
| Variable | Description |
|---|---|
| `VITE_API_BASE_URL` | Deployed HTTPS API URL for production / Android APK builds |
| `VITE_YOUTUBE_API_KEY` | Optional client-side YouTube key (if not using `/api/youtube/*` proxy) |

---

## Build the APK

### Prerequisites
- **Node.js 20+**
- **JDK 17** (required by Android Gradle Plugin)
- **Android Studio / Android SDK** (with Platform SDK 35+ and Build-Tools)

### Debug APK
```bash
cd "music 2/vite-project"
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```

### Release APK (Signed)
1. Place your keystore outside the repository (e.g. `~/marquee-local-tools/marquee-release.keystore`) and configure `music 2/vite-project/android/keystore.properties` (git-ignored):
   ```properties
   storeFile=/path/to/marquee-release.keystore
   storePassword=YOUR_STORE_PASSWORD
   keyAlias=marquee
   keyPassword=YOUR_KEY_PASSWORD
   ```
2. Run the release build script:
   ```bash
   cd "music 2/vite-project"
   VITE_API_BASE_URL=https://your-deployed-api-address npm run build:android
   # Output: android/app/build/outputs/apk/release/app-release.apk
   ```
   > **Note on Android WebView Background Playback:** YouTube IFrame embeds pause automatically when the Android WebView is backgrounded or the screen is locked due to YouTube Terms of Service and Android WebView lifecycle policies. Foreground playback, landscape fullscreen, and Media Session controls work while active.

---

## Attributions & Legal

- **TMDB:** This product uses the TMDB API but is not endorsed or certified by TMDB. Note that TMDB's free API tier is for **non-commercial use only**; a commercial deployment requires a TMDB commercial license.
- **JustWatch:** Where to watch data provided by JustWatch.
- **YouTube:** Embedded playback uses the official YouTube IFrame Player API.

---

## License

This project is licensed under the [MIT License](LICENSE).
