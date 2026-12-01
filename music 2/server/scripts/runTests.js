import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const mode = process.argv[2] || 'memory';
const env = {
  ...process.env,
  NODE_ENV: 'test',
  ALLOW_MEMORY_DB: mode === 'memory' ? 'true' : (process.env.ALLOW_MEMORY_DB || 'false'),
  RUN_REAL_DB_TESTS: mode === 'mysql' ? 'true' : 'false',
};

const testFile = mode === 'mysql' ? 'tests/mysql.test.ts' : 'tests/api.test.ts';
const isWindows = process.platform === 'win32';
const npxCmd = isWindows ? 'npx.cmd' : 'npx';

const child = spawn(npxCmd, ['tsx', testFile], {
  cwd: rootDir,
  env,
  stdio: 'inherit',
  shell: true,
});

child.on('exit', (code) => {
  process.exit(code || 0);
});
