# Free Cloud Deployment Guide (Render + TiDB Cloud Starter)

## 1. Database Setup (TiDB Cloud Starter)
1. Create a free **TiDB Cloud Starter** cluster.
2. Open the SQL Editor or connect with a MySQL client on port `4000` with TLS enabled.
3. Select your target database and import `marquee_schema_tidb.sql` (uses `CREATE TABLE IF NOT EXISTS` and omits `CREATE DATABASE` / `USE` so it runs cleanly inside your provisioned TiDB database).

## 2. Backend Deployment (Render Free Web Service)
1. Connect your repository on Render and use `render.yaml` (or configure manually with `Root Directory: server`).
2. **Build Command:** `npm ci && npm run build`
3. **Start Command:** `npm start` (runs `node dist/index.js`, binding `0.0.0.0` on `process.env.PORT`).
4. **Health Check Path:** `/health` (returns fast without touching the database; `/health/db` verifies live TiDB connectivity).
5. Set the environment variables in Render Dashboard:
   - `NODE_ENV=production`
   - `ALLOW_MEMORY_DB=false`
   - `DB_HOST`, `DB_PORT=4000`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL=true`
   - `JWT_SECRET`, `REFRESH_TOKEN_SECRET`
   - `ALLOWED_ORIGINS` (include your frontend URL plus `https://localhost,capacitor://localhost,http://localhost`)
   - Optional: `YOUTUBE_API_KEY`, `TMDB_API_KEY`, `TMDB_API_READ_TOKEN`

## 3. Frontend Build
- Build the Vite app with `VITE_API_BASE_URL` pointing to your Render service URL:
  ```bash
  cd vite-project
  npm ci && npm run build
  ```
- On cold starts, the app automatically displays **"Waking up the server..."** if `/api/health` takes over 5 seconds, retrying every 4 seconds for up to 90 seconds before offering a **Retry** button.
