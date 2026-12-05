import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env from server directory
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const FORBIDDEN_SAMPLE_SECRETS = new Set([
  'marquee_jwt_access_super_secret_key_change_me_in_prod_789456',
  'marquee_refresh_super_secret_key_change_me_in_prod_123456',
  'marquee_jwt_access_super_secret_key_change_me_in_prod',
  'marquee_refresh_super_secret_key_change_me_in_prod',
  'your_32_char_minimum_random_secret_here',
  'generate_with_npm_run_generate_secrets_min_32_chars',
  'secret',
  'changeme',
  'change_me',
  'password',
  'default',
]);

/**
 * Validates that production/runtime secrets are present, >= 32 characters,
 * and not set to sample/default placeholder values.
 * Halts execution immediately if insecure secrets are detected.
 */
export function validateSecrets(): void {
  const errors: string[] = [];

  const jwt = (process.env.JWT_SECRET || '').trim();
  const refresh = (process.env.REFRESH_TOKEN_SECRET || '').trim();

  // JWT_SECRET validation
  if (!jwt) {
    errors.push('JWT_SECRET is missing or empty.');
  } else if (jwt.length < 32) {
    errors.push(`JWT_SECRET must be at least 32 characters long (received ${jwt.length} characters).`);
  } else if (
    FORBIDDEN_SAMPLE_SECRETS.has(jwt.toLowerCase()) ||
    jwt.toLowerCase().includes('change_me') ||
    jwt.toLowerCase().includes('changeme')
  ) {
    errors.push('JWT_SECRET is set to an insecure sample/example placeholder.');
  }

  // REFRESH_TOKEN_SECRET validation
  if (!refresh) {
    errors.push('REFRESH_TOKEN_SECRET is missing or empty.');
  } else if (refresh.length < 32) {
    errors.push(
      `REFRESH_TOKEN_SECRET must be at least 32 characters long (received ${refresh.length} characters).`
    );
  } else if (
    FORBIDDEN_SAMPLE_SECRETS.has(refresh.toLowerCase()) ||
    refresh.toLowerCase().includes('change_me') ||
    refresh.toLowerCase().includes('changeme')
  ) {
    errors.push('REFRESH_TOKEN_SECRET is set to an insecure sample/example placeholder.');
  }

  if (jwt && refresh && jwt === refresh) {
    errors.push('JWT_SECRET and REFRESH_TOKEN_SECRET must not be identical.');
  }

  if (errors.length > 0) {
    console.error('\n' + '='.repeat(74));
    console.error(' [FATAL ERROR] INSECURE OR MISSING SECRETS - SERVER REFUSING TO START');
    console.error('='.repeat(74));
    errors.forEach((err) => console.error(`  ✖ ${err}`));
    console.error('');
    console.error(' Remediation:');
    console.error(' 1. Run "npm run generate-secrets" inside the server directory.');
    console.error(' 2. Copy the generated 64-hex-character keys into server/.env.');
    console.error('='.repeat(74) + '\n');
    process.exit(1);
  }
}

/**
 * Returns dynamic exact origins with NO wildcards.
 * Parses ALLOWED_ORIGINS and dynamically includes current TUNNEL_URL from the environment.
 */
export function getAllowedOrigins(): string[] {
  const origins = new Set<string>();

  const rawOrigins = process.env.ALLOWED_ORIGINS || 'http://localhost:5173,http://127.0.0.1:5173';
  rawOrigins
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean)
    .forEach((origin) => {
      // Strictly disallow any wildcard origins (e.g. *.trycloudflare.com)
      if (!origin.includes('*')) {
        origins.add(origin);
      }
    });

  // Always allow standard local dev servers & Capacitor native origins (exact origins)
  origins.add('http://localhost:5173');
  origins.add('http://127.0.0.1:5173');
  origins.add('https://localhost');
  origins.add('capacitor://localhost');
  origins.add('https://rishikesh-spec07.github.io');
  origins.add('http://localhost');

  // Read current tunnel URL dynamically from environment (e.g. TUNNEL_URL or CLOUDFLARE_TUNNEL_URL)
  const tunnelUrl = process.env.TUNNEL_URL || process.env.CLOUDFLARE_TUNNEL_URL;
  if (tunnelUrl && tunnelUrl.trim()) {
    const cleanTunnel = tunnelUrl.trim().replace(/\/+$/, '');
    if (!cleanTunnel.includes('*')) {
      origins.add(cleanTunnel);
    }
  }

  return Array.from(origins);
}

export const config = {
  port: parseInt(process.env.PORT || '5001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  allowMemoryDb: process.env.ALLOW_MEMORY_DB === 'true',

  // Database
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '3306', 10),
    user: process.env.DB_USER || 'marquee_app',
    password: process.env.DB_PASSWORD || '',
    name: process.env.DB_NAME || 'marquee',
    ssl: process.env.DB_SSL === 'true',
  },

  // JWT (No default fallback keys; will be validated by validateSecrets())
  jwtSecret: process.env.JWT_SECRET || '',
  refreshTokenSecret: process.env.REFRESH_TOKEN_SECRET || '',
  accessTokenExpiry: '15m',
  refreshTokenExpiryDays: 30,

  // CORS (Exact origins only, no wildcards)
  get allowedOrigins() {
    return getAllowedOrigins();
  },

  // Cookies
  cookieSecure: process.env.COOKIE_SECURE === 'true' || process.env.NODE_ENV === 'production',

  // YouTube API
  youtubeApiKey: process.env.YOUTUBE_API_KEY || '',

  // TMDB API Configuration (Server-side proxy only; never exposed to frontend)
  tmdb: {
    apiKey: process.env.TMDB_API_KEY || '',
    readToken: process.env.TMDB_API_READ_TOKEN || '',
  },
};
