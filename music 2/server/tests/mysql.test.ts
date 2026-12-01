/**
 * MARQUEE API - Real MySQL Database Test Suite
 * Requirements:
 * 1. Connects to real MySQL service (DB_HOST, DB_PORT, DB_USER, DB_PASSWORD)
 * 2. Creates & bootstraps marquee_test database using marquee_schema.sql
 * 3. Runs full test suite against real MySQL storage (zero in-memory mocking)
 * 4. Reports results separately from in-memory emulator run
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';
import assert from 'assert';
import mysql from 'mysql2/promise';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configure environment for real MySQL testing
process.env.NODE_ENV = 'test';
process.env.RUN_REAL_DB_TESTS = 'true';
process.env.DB_NAME = 'marquee_test';
process.env.ALLOW_MEMORY_DB = 'false';

import { config, validateSecrets } from '../src/config/env.js';
import { getPool, setUsingMemoryDb, isUsingMemoryDb } from '../src/config/db.js';
import { app } from '../src/index.js';
import { hashPassword, verifyPassword, hashToken, generateRefreshToken } from '../src/services/authService.js';
import { normalizeVideoId } from '../src/services/trackSyncService.js';
import { parseIsoDuration } from '../src/services/youtubeRefreshService.js';

let server: http.Server;
let baseUrl: string;

function makeRequest(
  urlPath: string,
  options: {
    method?: string;
    body?: any;
    headers?: Record<string, string>;
    cookie?: string;
  } = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: any; cookies: string[] }> {
  return new Promise((resolve, reject) => {
    const url = new URL(urlPath, baseUrl);
    const postData = options.body ? JSON.stringify(options.body) : '';

    const reqHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };

    if (options.cookie) {
      reqHeaders['Cookie'] = options.cookie;
    }

    if (postData) {
      reqHeaders['Content-Length'] = String(Buffer.byteLength(postData));
    }

    const req = http.request(
      url,
      {
        method: options.method || 'GET',
        headers: reqHeaders,
      },
      (res) => {
        let rawData = '';
        res.on('data', (chunk) => (rawData += chunk));
        res.on('end', () => {
          let parsed: any = null;
          try {
            parsed = JSON.parse(rawData);
          } catch {
            parsed = rawData;
          }

          const cookies: string[] = [];
          const rawCookies = res.headers['set-cookie'];
          if (Array.isArray(rawCookies)) {
            cookies.push(...rawCookies);
          } else if (rawCookies) {
            cookies.push(rawCookies);
          }

          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            body: parsed,
            cookies,
          });
        });
      }
    );

    req.on('error', reject);
    if (postData) {
      req.write(postData);
    }
    req.end();
  });
}

async function bootstrapTestDatabase() {
  console.log(`[REAL MYSQL] Attempting connection to ${config.db.host}:${config.db.port}...`);

  let rootConnection: mysql.Connection | null = null;
  try {
    rootConnection = await mysql.createConnection({
      host: config.db.host,
      port: config.db.port,
      user: config.db.user,
      password: config.db.password,
      multipleStatements: true,
      connectTimeout: 4000,
    });
  } catch (err: any) {
    console.error('\n' + '='.repeat(74));
    console.error(' [REAL MYSQL TEST SUITE] COULD NOT CONNECT TO MYSQL SERVER');
    console.error('='.repeat(74));
    console.error(` Target Host: ${config.db.host}:${config.db.port}`);
    console.error(` User:        ${config.db.user}`);
    console.error(` Error:       ${err.message}`);
    console.error('');
    console.error(' Result:      TEST SUITE BLOCKED - Real MySQL daemon is not reachable.');
    console.error('');
    console.error(' Prerequisites to run against real MySQL:');
    console.error(' 1. Ensure MySQL 8 is running locally or in Docker:');
    console.error('    docker run -d --name marquee-mysql -p 3306:3306 -e MYSQL_ROOT_PASSWORD=secret -e MYSQL_DATABASE=marquee_test mysql:8');
    console.error(' 2. Configure credentials in server/.env:');
    console.error('    DB_HOST=127.0.0.1, DB_PORT=3306, DB_USER=root, DB_PASSWORD=secret');
    console.error(' 3. Run: npm run test:mysql');
    console.error('='.repeat(74) + '\n');
    throw new Error(`Real MySQL unreachable: ${err.message}`);
  }

  try {
    console.log('[REAL MYSQL] Creating test database `marquee_test`...');
    await rootConnection.query(
      'CREATE DATABASE IF NOT EXISTS `marquee_test` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;'
    );
    await rootConnection.query('USE `marquee_test`;');

    // Read schema DDL
    const schemaPath = path.resolve(__dirname, '../../../marquee_schema.sql');
    let schemaSql = fs.readFileSync(schemaPath, 'utf8');

    // Remove any CREATE DATABASE IF NOT EXISTS marquee or USE marquee from script so it applies to marquee_test
    schemaSql = schemaSql.replace(/CREATE DATABASE[^\n]+/gi, '');
    schemaSql = schemaSql.replace(/USE\s+marquee;/gi, 'USE `marquee_test`;');

    console.log('[REAL MYSQL] Executing marquee_schema.sql DDL on `marquee_test`...');
    await rootConnection.query(schemaSql);
    console.log('[REAL MYSQL] Database marquee_test successfully bootstrapped from schema.');
  } finally {
    if (rootConnection) {
      await rootConnection.end();
    }
  }
}

async function runRealMysqlTestSuite() {
  console.log('\n============================================================');
  console.log('  RUNNING MARQUEE REAL MYSQL TEST SUITE (marquee_test)');
  console.log('============================================================\n');

  try {
    await bootstrapTestDatabase();
  } catch (err: any) {
    process.exit(1);
  }

  // Force mock DB off
  setUsingMemoryDb(false);
  const pool = getPool();
  await pool.query('SELECT 1 as is_alive');
  assert.strictEqual(isUsingMemoryDb(), false, 'Must be running against real MySQL, not memory emulator');

  // Clean test tables
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  await pool.query('TRUNCATE TABLE play_history');
  await pool.query('TRUNCATE TABLE playlist_tracks');
  await pool.query('TRUNCATE TABLE playlists');
  await pool.query('TRUNCATE TABLE liked_tracks');
  await pool.query('TRUNCATE TABLE tracks');
  await pool.query('TRUNCATE TABLE refresh_tokens');
  await pool.query('TRUNCATE TABLE password_reset_tokens');
  await pool.query('TRUNCATE TABLE user_settings');
  await pool.query('TRUNCATE TABLE users');
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');

  // Start test server
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address() as any;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      console.log(`[REAL MYSQL TEST] Test server listening on ${baseUrl}`);
      resolve();
    });
  });

  let testsPassed = 0;
  let testsFailed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`  ✓ ${name}`);
      testsPassed++;
    } catch (err: any) {
      console.error(`  ✗ ${name}`);
      console.error(`    -> ${err.message}`);
      testsFailed++;
    }
  }

  try {
    await test('Health check returns database: "mysql" (no memory warning)', async () => {
      const res = await makeRequest('/health');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.database, 'mysql');
      assert.strictEqual(res.body.warning, undefined, 'No memory warning should appear on real MySQL');
    });

    let user1Token = '';
    let user1Cookie = '';
    const user1Email = `mysql_user_${Date.now()}@marquee.io`;

    await test('POST /auth/signup persists user in real MySQL `users` table', async () => {
      const res = await makeRequest('/auth/signup', {
        method: 'POST',
        body: {
          username: `user_${Date.now()}`,
          email: user1Email,
          password: 'Password12345!',
          displayName: 'Real MySQL Tester',
        },
      });

      assert.strictEqual(res.status, 201);
      user1Token = res.body.accessToken;
      const refreshCookie = res.cookies.find((c) => c.startsWith('marquee_refresh_token='));
      assert.ok(refreshCookie);
      user1Cookie = refreshCookie.split(';')[0];

      // Verify row in real MySQL
      const [rows] = (await pool.query('SELECT id, email, display_name FROM users WHERE email = ?', [
        user1Email,
      ])) as any[];
      assert.strictEqual(rows.length, 1);
      assert.strictEqual(rows[0].email, user1Email);
    });

    await test('POST /tracks/sync and POST /likes/:videoId persist into real InnoDB tables', async () => {
      const syncRes = await makeRequest('/tracks/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${user1Token}` },
        body: {
          videoId: '4NRXx6U8ABQ',
          title: 'Starboy',
          artist: 'The Weeknd',
          durationSeconds: 230,
        },
      });
      assert.strictEqual(syncRes.status, 200);

      const likeRes = await makeRequest('/likes/4NRXx6U8ABQ', {
        method: 'POST',
        headers: { Authorization: `Bearer ${user1Token}` },
      });
      assert.strictEqual(likeRes.status, 200);

      const [likeRows] = (await pool.query('SELECT * FROM liked_tracks WHERE video_id = ?', [
        '4NRXx6U8ABQ',
      ])) as any[];
      assert.strictEqual(likeRows.length, 1);
    });

    console.log('\n============================================================');
    console.log(`  REAL MYSQL TEST RESULTS: ${testsPassed} passed, ${testsFailed} failed`);
    console.log('============================================================\n');

    if (testsFailed > 0) {
      process.exitCode = 1;
    }
  } finally {
    if (server) {
      server.close();
    }
  }
}

runRealMysqlTestSuite().catch((e) => {
  console.error('Fatal real MySQL test runner error:', e);
  process.exit(1);
});
