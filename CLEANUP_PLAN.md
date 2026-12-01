# MARQUEE Cleanup Plan (Dry Run)

**Active Working Directory:** `/Users/rishikesh/Businees/music 6`  
*(Older copy folders such as `music 5` are untouched.)*  
**Pre-Cleanup Git Snapshot:** `3f609ef` (`pre-cleanup snapshot`)

Nothing has been deleted yet. Review the list below and reply **`approved`** (or tell me which items to keep). Once approved, items will be moved to `_to_delete/` first so we can build and run all tests before permanent deletion.

---

## 1. Loose Files, Old Duplicates & Temporary Diagnostics

| Category | Path | Size | Status | Notes |
|---|---|---:|---|---|
| Loose Media / HTML (Root) | `WhatsApp Video 2026-09-30 at 9.24.26 AM.mp4` | 1.8 MB | **Safe** | Unreferenced WhatsApp video in root |
| Loose Media / HTML (Root) | `Nova Ross — Artist Profile (1).html` | 40 KB | **Safe** | Unreferenced exported HTML copy |
| Loose Media / HTML (`music 2/`) | `music 2/Nova Ross ΓÇö Artist Profile (1).html` | 64 KB | **Safe** | Unreferenced garbled-filename HTML copy |
| Loose Media / HTML (`music 2/`) | `music 2/WhatsApp Image 2026-09-30 at 9.22.40 AM.jpeg` | 12 KB | **Safe** | Unreferenced WhatsApp image |
| Loose Media / HTML (`music 2/`) | `music 2/index.html` | 64 KB | **Safe** | Unused root HTML (Vite uses `music 2/vite-project/index.html`) |
| Audit Reports & Logs | `audit-report.json`, `audit-report.md` | 12 KB | **Safe** | Generated catalog audit reports in root |
| Audit Reports & Logs | `music 2/audit-report.json`, `music 2/audit-report.md` | 12 KB | **Safe** | Generated catalog audit reports in `music 2/` |
| Test Output / Caches | `test-results/` | 4 KB | **Safe** | Playwright transient output (now git-ignored) |
| Test Output / Caches | `music 2/vite-project/test-results/` | 4 KB | **Safe** | Playwright transient output (now git-ignored) |
| Scratch & Temp Scripts | `music 2/vite-project/scratch/` (`run_cdp_profile.js`, `tonearm_test.png`, `transparent_test.png`) | 692 KB | **Safe** | Scratch/debug captures |
| Scratch & Temp Scripts | `music 2/vite-project/rewrite.py` | 8 KB | **Safe** | One-off Python rewrite script |
| Scratch & Temp Scripts | `music 2/vite-project/tests/playback_regression.spec.ts.bak` | 12 KB | **Safe** | `.bak` backup file |
| Scratch & Temp Scripts | `music 2/perf_baseline.js`, `music 2/perf_cdp_audit.js` | 8 KB | **Safe** | One-off performance audit scripts |
| Scratch & Temp Scripts | `music 2/vite-project/scripts/` (empty directory) | 0 B | **Safe** | Empty folder |
| Backup Source File | `music 2/tools/original_songsData.ts` | 96 KB | **Safe** | Unreferenced backup of `songsData.ts` |
| System Metadata | `.DS_Store` (root, `music 2/`, `music 2/vite-project/`) | ~22 KB | **Safe** | macOS Finder metadata (now git-ignored) |
| Duplicate Root Folders | `scripts/audit-catalog.mjs` | 12 KB | **Needs review** | Duplicate of `music 2/scripts/audit-catalog.mjs` |
| Duplicate Root Folders | `tests/screenshots/` (8 PNGs from Nov 6) | 3.6 MB | **Needs review** | Older subset duplicate of `music 2/vite-project/tests/screenshots/` (the active Playwright baseline folder) |
| Tunnel Binary | `music 2/tools/cloudflared` | 38 MB | **Needs review** | Local macOS binary used by `start-tunnel.js`; `start-tunnel.js` falls back to system `cloudflared` or `npx cloudflared`. Should not be pushed to GitHub. |

**Subtotal (Loose/Temp/Duplicates):** ~6.4 MB (or ~44.4 MB if `music 2/tools/cloudflared` is included).

---

## 2. Unreferenced Assets in `music 2/vite-project/public/`

References checked across `music 2/vite-project/src/`, `index.html`, and `manifest.json`:
- **Referenced (KEEP):** `favicon.svg` (9.5 KB), `marquee-emblem.png` (193 KB), `marquee-text.png` (163 KB), `marquee-vinyl.png` (22 KB), `manifest.json`, `_redirects`.
- **Unreferenced Candidates:**

| File | Size | Status | Notes |
|---|---:|---|---|
| `public/emblem-center-m.png`, `emblem-left-wave.png`, `emblem-reconstructed.png`, `emblem-right-wave.png` | ~450 KB | **Safe** | Intermediate logo assembly slices |
| `public/wave-center.png`, `wave-l1..l3.png`, `wave-r1..r3.png` | ~261 KB | **Safe** | Intermediate waveform slices |
| `public/marquee-transparent.png` | 367 KB | **Safe** | Unreferenced logo variant |
| `public/icons.svg` | 5 KB | **Safe** | Unreferenced Vite template SVG |
| `public/nova-ross.html`, `public/profile.html` | 123 KB | **Safe** | Unreferenced HTML exports in `public/` |
| `public/marquee-logo.png` | 684 KB | **Needs review** | Unreferenced in app code, may be useful as source for Android adaptive icon/splash in Part 3 (though `marquee-emblem.png` is also available) |
| `public/sw.js` | 373 B | **Needs review** | Flagged by `knip` as unused, but may be registered for PWA/offline support |

**Subtotal (`public/` unreferenced):** ~1.9 MB.

---

## 3. Unused Source Files, Exports & npm Dependencies (`npx knip`)

### Frontend (`music 2/vite-project`)
- **Unused Files (9):**
  - `src/components/GuestDataMergeModal.tsx` — **Needs review** (check if intentionally kept for Part 5 guest merge or superseded)
  - `src/components/HeroCarousel.tsx` — **Needs review**
  - `src/components/MarqueeAnimatedLogo.tsx` — **Needs review**
  - `src/components/PlaylistsModal.tsx` — **Needs review**
  - `src/components/QueueModal.tsx` — **Needs review**
  - `src/components/VirtualList.tsx` — **Needs review**
  - `src/config/searchChips.ts` — **Needs review**
  - `src/services/lyricsStorage.ts` — **Needs review**
  - `public/sw.js` — **Needs review**
- **Unused npm Dependencies (3):**
  - `clsx`, `framer-motion`, `tailwind-merge` — **Needs review** (safe to uninstall if unused, keeps bundle & `node_modules` clean)
- **Unused Exports / Types:** 24 unused exports and 17 unused exported types reported by `knip` (kept in place unless you want a code refactor; removing unused exports is optional).

### Backend (`music 2/server`)
- **Files flagged by `knip` that MUST BE KEPT:**
  - `tests/api.test.ts`, `tests/mysql.test.ts` — **KEEP** (executed dynamically by `scripts/runTests.js` via `npm run test`)
- **Unused npm Dependencies (2):**
  - `express-rate-limit` (`dependencies`), `@types/bcryptjs` (`devDependencies`) — **Needs review** (custom rate limiter is used in `src/middleware/rateLimiter.ts`)

---

## 4. Build Outputs & `node_modules` (Git-Ignored, Not Deleted Unless Requested)

| Path | Size | Status |
|---|---:|---|
| `music 2/vite-project/dist/` | 3.8 MB | Git-ignored (regenerated by `npm run build`) |
| `music 2/node_modules/` | 12 KB | Git-ignored |
| `music 2/vite-project/node_modules/` | 348 MB | Git-ignored |
| `music 2/server/node_modules/` | 49 MB | Git-ignored |

---

## 5. Protected Files (NEVER Deleted or Moved)
- `music 2/marquee_schema.sql` and `music 2/server/scripts/migrations/*`
- `music 2/server/.env` (kept locally, git-ignored) and `music 2/server/.env.example`
- `music 2/server/src/**` and `music 2/vite-project/src/**` (unless you explicitly approve removing any `knip`-flagged unused file above)
- Referenced public assets (`favicon.svg`, `marquee-emblem.png`, `marquee-text.png`, `marquee-vinyl.png`, `manifest.json`, `_redirects`)
- All `package.json`, `package-lock.json`, and `pnpm-lock.yaml` files
- Active Playwright baseline screenshots in `music 2/vite-project/tests/screenshots/`
- `music 2/README.md` and `.git/`
