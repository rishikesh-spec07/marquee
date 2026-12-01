import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

console.log('\n============================================================');
console.log('  STARTING SOUNDSPHERE FULL-STACK SYSTEM (BACKEND + FRONTEND)');
console.log('============================================================\n');

// 1. Launch Backend Server (Port 5001)
const server = spawn(npmCmd, ['run', 'start'], {
  cwd: path.resolve(__dirname, 'server'),
  stdio: 'pipe',
  shell: true,
  env: { ...process.env, PORT: '5001' }
});

server.stdout?.on('data', (data) => {
  process.stdout.write(`\x1b[36m[SERVER]\x1b[0m ${data}`);
});

server.stderr?.on('data', (data) => {
  process.stderr.write(`\x1b[31m[SERVER ERROR]\x1b[0m ${data}`);
});

server.on('close', (code) => {
  console.log(`[SERVER] process exited with code ${code}`);
});

// 2. Launch Vite Client Frontend (Port 5173 / auto port)
const client = spawn(npmCmd, ['run', 'dev'], {
  cwd: path.resolve(__dirname, 'vite-project'),
  stdio: 'pipe',
  shell: true
});

client.stdout?.on('data', (data) => {
  process.stdout.write(`\x1b[32m[CLIENT]\x1b[0m ${data}`);
});

client.stderr?.on('data', (data) => {
  process.stderr.write(`\x1b[33m[CLIENT WARN]\x1b[0m ${data}`);
});

client.on('close', (code) => {
  console.log(`[CLIENT] process exited with code ${code}`);
});

// Clean shutdown on Ctrl+C
const shutdown = () => {
  console.log('\nStopping backend and frontend processes...');
  try {
    server.kill();
    client.kill();
  } catch (e) {}
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
