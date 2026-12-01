#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import https from 'https';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Find workspace root
let workspaceRoot = path.resolve(__dirname, '..');
if (!fs.existsSync(path.join(workspaceRoot, 'music 2'))) {
  workspaceRoot = path.resolve(workspaceRoot, '..');
}
const viteProjectDir = path.join(workspaceRoot, 'music 2', 'vite-project');
const songsDataPath = path.join(viteProjectDir, 'src', 'data', 'songsData.ts');

if (!fs.existsSync(songsDataPath)) {
  console.error(`Cannot find songsData.ts at ${songsDataPath}`);
  process.exit(1);
}

// Check for YouTube API key in process.env or server/.env
let apiKey = process.env.YOUTUBE_API_KEY || '';
if (!apiKey) {
  const serverEnvPath = path.join(workspaceRoot, 'music 2', 'server', '.env');
  if (fs.existsSync(serverEnvPath)) {
    const envText = fs.readFileSync(serverEnvPath, 'utf8');
    const match = envText.match(/^\s*YOUTUBE_API_KEY\s*=\s*(["']?)(.*?)\1\s*$/m);
    if (match && match[2] && match[2].trim()) {
      apiKey = match[2].trim();
    }
  }
}

const isApiKeyConfigured = Boolean(apiKey);

// Parse songsData.ts
const content = fs.readFileSync(songsDataPath, 'utf8');
const tracks = [];
const blockRegex = /\{\s*id:\s*['"]([^'"]+)['"][\s\S]*?\n\s*\}(?=,|\s*\])/g;
let blockMatch;

while ((blockMatch = blockRegex.exec(content)) !== null) {
  const block = blockMatch[0];
  const idM = block.match(/id:\s*['"]([^'"]+)['"]/);
  const titleM = block.match(/title:\s*['"]([^'"]+)['"]/);
  const artistM = block.match(/artist:\s*['"]([^'"]+)['"]/);
  const albumM = block.match(/album:\s*['"]([^'"]+)['"]/);
  const durationM = block.match(/duration:\s*(\d+)/);
  const ytM = block.match(/youtubeId:\s*['"]([^'"]+)['"]/);

  if (titleM) {
    tracks.push({
      id: idM ? idM[1] : '',
      title: titleM ? titleM[1] : '',
      artist: artistM ? artistM[1] : '',
      album: albumM ? albumM[1] : '',
      duration: durationM ? Number(durationM[1]) : 0,
      videoId: ytM ? ytM[1] : ''
    });
  }
}

// Cap at 150
const auditTracks = tracks.slice(0, 150);

console.log(`Auditing ${auditTracks.length} tracks. Method: ${isApiKeyConfigured ? 'YouTube Data API v3 (videos.list)' : 'YouTube oEmbed API'}`);

// Normalization helpers
function normalizeTitle(str) {
  if (!str) return '';
  return str
    .toLowerCase()
    .replace(/\(official\s*(?:video|music\s*video|audio|lyric(?:al)?(?:\s*video)?)\)/gi, '')
    .replace(/\[official\s*(?:video|music\s*video|audio|lyric(?:al)?(?:\s*video)?)\)/gi, '')
    .replace(/\(lyric(?:al)?(?:\s*video)?\)/gi, '')
    .replace(/\[lyric(?:al)?(?:\s*video)?\]/gi, '')
    .replace(/from\s+["'][^"']+["']/gi, '')
    .replace(/\|\s*[^|]+$/g, '')
    .replace(/[^a-z0-9]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseIsoDuration(pt) {
  if (!pt) return 0;
  const m = pt.match(/PT(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (Number(m[1] || 0) * 60) + Number(m[2] || 0);
}

function httpsGet(url) {
  return new Promise((resolve) => {
    https.get(url, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({ statusCode: res.statusCode, body: data });
      });
    }).on('error', (err) => {
      resolve({ statusCode: 0, error: err.message });
    });
  });
}

async function auditWithOembed(track) {
  if (!track.videoId) {
    return {
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      videoId: track.videoId,
      classification: 'NOT_EMBEDDABLE',
      reason: 'No videoId configured'
    };
  }

  const oembedUrl = `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${track.videoId}&format=json`;
  const res = await httpsGet(oembedUrl);

  if (res.statusCode !== 200) {
    return {
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      videoId: track.videoId,
      classification: 'NOT_EMBEDDABLE',
      httpStatus: res.statusCode,
      reason: res.statusCode === 401 ? 'Private/Embed restricted (401)' : 'Not found/Removed (404)'
    };
  }

  try {
    const data = JSON.parse(res.body);
    const videoTitle = data.title || '';
    const normVideoTitle = normalizeTitle(videoTitle);
    const normCatalogTitle = normalizeTitle(track.title);

    const matchesTitle = normVideoTitle.includes(normCatalogTitle) || normCatalogTitle.includes(normVideoTitle);

    if (!matchesTitle) {
      return {
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        videoId: track.videoId,
        videoTitle,
        channel: data.author_name,
        classification: 'WRONG_SONG',
        reason: `Video title "${videoTitle}" does not contain catalog title "${track.title}"`
      };
    }

    return {
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      videoId: track.videoId,
      videoTitle,
      channel: data.author_name,
      classification: 'OK'
    };
  } catch (err) {
    return {
      trackId: track.id,
      title: track.title,
      artist: track.artist,
      videoId: track.videoId,
      classification: 'NOT_EMBEDDABLE',
      reason: 'oEmbed JSON parse error'
    };
  }
}

async function auditWithApiKey(allTracks) {
  const results = [];
  // Batch videos.list by 50
  for (let i = 0; i < allTracks.length; i += 50) {
    const batch = allTracks.slice(i, i + 50);
    const idMap = new Map();
    batch.forEach(t => {
      if (t.videoId) idMap.set(t.videoId, t);
    });

    const validIds = batch.map(t => t.videoId).filter(Boolean);
    const url = `https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status&id=${validIds.join(',')}&key=${apiKey}`;
    const res = await httpsGet(url);

    let items = [];
    if (res.statusCode === 200) {
      try {
        const json = JSON.parse(res.body);
        items = json.items || [];
      } catch (e) {}
    }

    const returnedMap = new Map();
    items.forEach(it => returnedMap.set(it.id, it));

    for (const track of batch) {
      if (!track.videoId) {
        results.push({
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          videoId: '',
          classification: 'NOT_EMBEDDABLE',
          reason: 'No videoId configured'
        });
        continue;
      }

      const item = returnedMap.get(track.videoId);
      if (!item) {
        results.push({
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          videoId: track.videoId,
          classification: 'NOT_EMBEDDABLE',
          reason: 'Video removed or not returned by YouTube API'
        });
        continue;
      }

      const isEmbeddable = item.status?.embeddable === true;
      const isPublic = item.status?.privacyStatus === 'public';
      if (!isEmbeddable || !isPublic) {
        results.push({
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          videoId: track.videoId,
          videoTitle: item.snippet?.title,
          channel: item.snippet?.channelTitle,
          classification: 'NOT_EMBEDDABLE',
          reason: `embeddable=${isEmbeddable}, privacyStatus=${item.status?.privacyStatus}`
        });
        continue;
      }

      const videoTitle = item.snippet?.title || '';
      const normVideoTitle = normalizeTitle(videoTitle);
      const normCatalogTitle = normalizeTitle(track.title);
      const matchesTitle = normVideoTitle.includes(normCatalogTitle) || normCatalogTitle.includes(normVideoTitle);

      const videoDuration = parseIsoDuration(item.contentDetails?.duration);
      const durationDiff = track.duration > 0 ? Math.abs(videoDuration - track.duration) : 0;
      const exceedsDuration = track.duration > 0 && durationDiff > 15;

      if (!matchesTitle || exceedsDuration) {
        results.push({
          trackId: track.id,
          title: track.title,
          artist: track.artist,
          videoId: track.videoId,
          videoTitle,
          videoDuration,
          catalogDuration: track.duration,
          channel: item.snippet?.channelTitle,
          classification: 'WRONG_SONG',
          reason: !matchesTitle
            ? `Title mismatch: "${videoTitle}" vs "${track.title}"`
            : `Duration difference (${durationDiff}s) exceeds 15s (video=${videoDuration}s, cat=${track.duration}s)`
        });
        continue;
      }

      results.push({
        trackId: track.id,
        title: track.title,
        artist: track.artist,
        videoId: track.videoId,
        videoTitle,
        videoDuration,
        catalogDuration: track.duration,
        channel: item.snippet?.channelTitle,
        classification: 'OK'
      });
    }
  }
  return results;
}

async function run() {
  const startTime = Date.now();
  let results = [];

  if (isApiKeyConfigured) {
    results = await auditWithApiKey(auditTracks);
  } else {
    // Process with oEmbed concurrently with limit 5
    const queue = [...auditTracks];
    const workers = Array.from({ length: 5 }, async () => {
      while (queue.length > 0) {
        const item = queue.shift();
        if (item) {
          const res = await auditWithOembed(item);
          results.push(res);
        }
      }
    });
    await Promise.all(workers);
  }

  // Sort back to catalog order
  const orderMap = new Map(auditTracks.map((t, idx) => [t.id, idx]));
  results.sort((a, b) => (orderMap.get(a.trackId) || 0) - (orderMap.get(b.trackId) || 0));

  const okCount = results.filter(r => r.classification === 'OK').length;
  const notEmbeddableCount = results.filter(r => r.classification === 'NOT_EMBEDDABLE').length;
  const wrongSongCount = results.filter(r => r.classification === 'WRONG_SONG').length;

  const durationSec = ((Date.now() - startTime) / 1000).toFixed(1);

  // Write audit-report.json
  const reportJson = {
    timestamp: new Date().toISOString(),
    auditMethod: isApiKeyConfigured ? 'YouTube Data API v3 (videos.list)' : 'YouTube oEmbed',
    durationSeconds: Number(durationSec),
    summary: {
      total: results.length,
      ok: okCount,
      notEmbeddable: notEmbeddableCount,
      wrongSong: wrongSongCount
    },
    results
  };

  const jsonPath = path.join(workspaceRoot, 'audit-report.json');
  fs.writeFileSync(jsonPath, JSON.stringify(reportJson, null, 2));

  // Write audit-report.md
  const mdLines = [
    '# Catalog Video Integrity Audit Report',
    '',
    `- **Date**: ${new Date().toISOString()}`,
    `- **Method**: ${isApiKeyConfigured ? 'YouTube Data API v3 (`videos.list`)' : 'YouTube oEmbed API'}`,
    `- **Duration**: ${durationSec}s`,
    `- **Total Tracks Audited**: ${results.length}`,
    `- **OK**: ${okCount}`,
    `- **NOT_EMBEDDABLE**: ${notEmbeddableCount}`,
    `- **WRONG_SONG**: ${wrongSongCount}`,
    '',
    '## Detailed Track Status',
    '',
    '| # | Title | Artist | Video ID | Status | Channel / Details |',
    '|---|---|---|---|---|---|'
  ];

  results.forEach((r, idx) => {
    const details = r.classification === 'OK'
      ? `${r.channel || 'Verified'} - "${r.videoTitle || ''}"`
      : `${r.reason || ''}`;
    mdLines.push(`| ${idx + 1} | ${r.title} | ${r.artist} | \`${r.videoId || 'none'}\` | **${r.classification}** | ${details.replace(/\|/g, '-')} |`);
  });

  const mdPath = path.join(workspaceRoot, 'audit-report.md');
  fs.writeFileSync(mdPath, mdLines.join('\n'));

  // Also copy to music 2 directory for convenience
  const jsonPath2 = path.join(workspaceRoot, 'music 2', 'audit-report.json');
  const mdPath2 = path.join(workspaceRoot, 'music 2', 'audit-report.md');
  try {
    fs.writeFileSync(jsonPath2, JSON.stringify(reportJson, null, 2));
    fs.writeFileSync(mdPath2, mdLines.join('\n'));
  } catch (e) {}

  console.log('--- AUDIT COMPLETE ---');
  console.log(`Audited: ${results.length} | OK: ${okCount} | NOT_EMBEDDABLE: ${notEmbeddableCount} | WRONG_SONG: ${wrongSongCount}`);
  console.log(`Saved: audit-report.md & audit-report.json`);
}

run().catch(console.error);
