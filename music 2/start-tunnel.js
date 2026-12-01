import { spawn, execSync } from 'child_process';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isWindows = process.platform === 'win32';
const npmCmd = isWindows ? 'npm.cmd' : 'npm';

// Helper to determine local Wi-Fi / LAN IP address
function getLocalIp() {
  try {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name]) {
        if (net.family === 'IPv4' && !net.internal) {
          return net.address;
        }
      }
    }
  } catch {}
  return 'localhost';
}

const localIp = getLocalIp();

// Resolve cloudflared binary (~/marquee-local-tools -> local tools/ -> system PATH -> npx fallback)
let cloudflaredBin = path.resolve(os.homedir(), 'marquee-local-tools', isWindows ? 'cloudflared.exe' : 'cloudflared');
let cloudflaredArgsPrefix = [];

if (!fs.existsSync(cloudflaredBin)) {
  cloudflaredBin = path.resolve(__dirname, 'tools', isWindows ? 'cloudflared.exe' : 'cloudflared');
}

if (!fs.existsSync(cloudflaredBin)) {
  try {
    const whichCmd = isWindows ? 'where cloudflared' : 'which cloudflared';
    const found = execSync(whichCmd, { stdio: 'pipe' }).toString().trim().split('\n')[0].trim();
    if (found && fs.existsSync(found)) {
      cloudflaredBin = found;
    }
  } catch {}
}

if (!fs.existsSync(cloudflaredBin)) {
  cloudflaredBin = isWindows ? 'npx.cmd' : 'npx';
  cloudflaredArgsPrefix = ['--yes', 'cloudflared'];
}

console.log('\n========================================================================');
console.log('   STARTING SOUNDSPHERE FULL-STACK SUITE + CLOUDFLARE QUICK TUNNEL');
console.log('========================================================================\n');

// 1. Launch Backend Server (Port 5001)
const server = spawn(npmCmd, ['run', 'start'], {
  cwd: path.resolve(__dirname, 'server'),
  stdio: 'pipe',
  shell: isWindows,
  env: { ...process.env, PORT: '5001' },
});

server.stdout?.on('data', (data) => {
  process.stdout.write(`\x1b[36m[SERVER]\x1b[0m ${data}`);
});

server.stderr?.on('data', (data) => {
  process.stderr.write(`\x1b[31m[SERVER ERROR]\x1b[0m ${data}`);
});

// 2. Build and Launch Vite Preview (Port 5173)
// Pre-building bundles 1,900+ modules into 3 compact assets, preventing mobile stream timeouts
console.log('\x1b[33m[CLIENT]\x1b[0m Building optimized bundle for remote device performance...');
try {
  execSync(`${npmCmd} run build`, {
    cwd: path.resolve(__dirname, 'vite-project'),
    stdio: 'pipe',
  });
  console.log('\x1b[32m[CLIENT]\x1b[0m Optimized production bundle ready!\n');
} catch (e) {
  console.warn('\x1b[33m[CLIENT WARN]\x1b[0m Build step had a warning/error, attempting to serve existing dist...');
}

const client = spawn(npmCmd, ['run', 'preview'], {
  cwd: path.resolve(__dirname, 'vite-project'),
  stdio: 'pipe',
  shell: isWindows,
});

client.stdout?.on('data', (data) => {
  process.stdout.write(`\x1b[32m[CLIENT]\x1b[0m ${data}`);
});

client.stderr?.on('data', (data) => {
  process.stderr.write(`\x1b[33m[CLIENT WARN]\x1b[0m ${data}`);
});

// 3. Launch Cloudflare Tunnel with HTTP/2 and IPv4 to avoid QUIC UDP packet drops
let tunnelProcess = null;
let tunnelUrlFound = false;

function startTunnel() {
  console.log('\n\x1b[35m[TUNNEL]\x1b[0m Establishing Cloudflare Tunnel (HTTP/2 + IPv4) to http://127.0.0.1:5173 ...\n');

  const tunnelArgs = [
    ...cloudflaredArgsPrefix,
    'tunnel',
    '--protocol',
    'http2',
    '--edge-ip-version',
    '4',
    '--url',
    'http://127.0.0.1:5173',
  ];

  tunnelProcess = spawn(cloudflaredBin, tunnelArgs, {
    stdio: 'pipe',
    shell: false,
  });

  const handleTunnelOutput = (data) => {
    const text = data.toString();

    // Search for trycloudflare.com URL (exclude api.trycloudflare.com)
    const match = text.match(/https:\/\/(?!api\.)[a-zA-Z0-9-]+\.trycloudflare\.com/);
    if (match && !tunnelUrlFound) {
      tunnelUrlFound = true;
      const url = match[0];
      const lanUrl = `http://${localIp}:5173`;
      const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(url)}`;
      const lanQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(lanUrl)}`;

      // Save to .tunnel-url for quick reference
      try {
        fs.writeFileSync(path.resolve(__dirname, '.tunnel-url'), `${url}\n`);
      } catch {}

      console.log('\n\x1b[32m' + '='.repeat(74));
      console.log('  🚀 SOUNDSPHERE IS NOW LIVE FOR REMOTE DEVICES!');
      console.log('='.repeat(74) + '\x1b[0m');
      console.log(`\n  \x1b[1m\x1b[36mOption 1 (Cloudflare Tunnel - Anywhere):\x1b[0m  \x1b[1m\x1b[32m${url}\x1b[0m`);
      console.log(`  \x1b[36mOption 2 (Local Wi-Fi Network - Same Wi-Fi):\x1b[0m  \x1b[1m\x1b[32m${lanUrl}\x1b[0m`);
      console.log(`  \x1b[36mLocal Machine:\x1b[0m                              http://localhost:5173`);
      console.log(`\n  \x1b[36mCloudflare QR:\x1b[0m ${qrUrl}`);
      console.log(`  \x1b[36mWi-Fi QR:\x1b[0m      ${lanQrUrl}`);
      console.log('\n  \x1b[33mOpen either URL on your phone or tablet browser!\x1b[0m');
      console.log('\x1b[32m' + '='.repeat(74) + '\x1b[0m\n');
    }

    // Print errors, warnings, and connection notifications
    if (text.includes('ERR') || text.includes('error') || text.includes('Registered tunnel connection') || text.includes('INF')) {
      process.stdout.write(`\x1b[35m[TUNNEL]\x1b[0m ${text}`);
    }
  };

  tunnelProcess.stdout?.on('data', handleTunnelOutput);
  tunnelProcess.stderr?.on('data', handleTunnelOutput);

  tunnelProcess.on('close', (code) => {
    console.log(`\x1b[35m[TUNNEL]\x1b[0m Process exited with code ${code}`);
  });
}

// Start tunnel after short delay to let Vite preview spin up
setTimeout(startTunnel, 3000);

// Graceful cleanup
const shutdown = () => {
  console.log('\nStopping backend, frontend, and Cloudflare tunnel...');
  try {
    server?.kill();
    client?.kill();
    tunnelProcess?.kill();
  } catch (e) {}
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
