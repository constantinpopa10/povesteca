import { createServer } from 'node:http';
import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream';
import { createGzip } from 'node:zlib';
import { execFile } from 'node:child_process';

const HOME = process.env.HOME || '/data/data/com.termux/files/home';
const ROOT = process.env.POVESTECA_ROOT || path.join(HOME, 'povesteca', 'dist');
const CATALOG = process.env.POVESTECA_CATALOG || path.join(HOME, 'povesteca', 'catalog', 'versions.json');
const DATA_DIR = process.env.POVESTECA_DATA_DIR || path.join(HOME, '.local', 'share', 'povesteca');
const DATA_FILE = path.join(DATA_DIR, 'ratings.json');
const CAST_FILE = path.join(DATA_DIR, 'cast-sessions.json');
const SHARED_FILE = path.join(DATA_DIR, 'shared-library.json');
const HOST = '0.0.0.0';
const PREFIX = process.env.PREFIX || '/data/data/com.termux/files/usr';
const CATT_BIN = path.join(PREFIX, 'bin', 'catt');
const PORT = Number(process.env.POVESTECA_PORT || 8080);
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.xml':'application/xml; charset=utf-8', '.txt':'text/plain; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.webp':'image/webp', '.ico':'image/x-icon', '.woff2':'font/woff2', '.mp3':'audio/mpeg' };
let state = { salt: randomBytes(32).toString('hex'), ratings: {}, votes: {}, lastVote: {} };
let castVersions = new Map();
let castSessions = {};
let castDeviceCache = new Map();
let castDeviceCacheAt = 0;
let castScanPending = null;
let writeQueue = Promise.resolve();
let castWriteQueue = Promise.resolve();
const sharedKeys = ['favStories', 'favVersions', 'favPeople', 'favSources', 'favCols'];
let shared = { favorites: {}, history: [], positions: {} };
let sharedWriteQueue = Promise.resolve();

async function loadState() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    const saved = JSON.parse(await fs.readFile(DATA_FILE, 'utf8'));
    if (saved && saved.ratings && saved.votes && saved.lastVote && saved.salt) state = saved;
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('Ratings data unreadable; starting empty:', e.message);
  }
  const versions = JSON.parse(await fs.readFile(CATALOG, 'utf8'));
  castVersions = new Map(versions.map(v => [v.id, v]));
  try { castSessions = JSON.parse(await fs.readFile(CAST_FILE, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') console.error('Cast sessions unreadable:', e.message); }
  try { shared = JSON.parse(await fs.readFile(SHARED_FILE, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
}
function persist() {
  const snapshot = JSON.stringify(state);
  writeQueue = writeQueue.then(async () => {
    const tmp = DATA_FILE + '.tmp';
    await fs.writeFile(tmp, snapshot, { mode: 0o600 });
    await fs.rename(tmp, DATA_FILE);
  });
  return writeQueue;
}
function persistCast() {
  const snapshot = JSON.stringify(castSessions);
  castWriteQueue = castWriteQueue.catch(() => {}).then(async () => {
    const tmp = CAST_FILE + '.tmp';
    await fs.writeFile(tmp, snapshot, { mode: 0o600 });
    await fs.rename(tmp, CAST_FILE);
  });
  return castWriteQueue;
}
function persistShared() {
  const snapshot = JSON.stringify(shared, null, 2);
  sharedWriteQueue = sharedWriteQueue.catch(() => {}).then(async () => {
    const tmp = SHARED_FILE + '.tmp';
    await fs.writeFile(tmp, snapshot, { mode: 0o600 });
    await fs.rename(tmp, SHARED_FILE);
  });
  return sharedWriteQueue;
}
function pruneExpiredVotes() {
  const now = Date.now();
  let changed = false;
  for (const [key, expires] of Object.entries(state.votes)) if (expires <= now) { delete state.votes[key]; changed = true; }
  for (const [key, timestamp] of Object.entries(state.lastVote)) if (timestamp + 20 * 60 * 1000 <= now) { delete state.lastVote[key]; changed = true; }
  if (changed) persist().catch(e => console.error('Could not prune rating limits:', e.message));
}
function ipKey(req) {
  const raw = req.socket.remoteAddress || 'unknown';
  return createHash('sha256').update(state.salt + ':' + raw).digest('hex');
}
function send(res, status, data, extra = {}) {
  res.writeHead(status, { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', 'x-content-type-options':'nosniff', ...extra });
  res.end(JSON.stringify(data));
}
async function requestBody(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 10000) throw new Error('large');
  }
  return JSON.parse(text || '{}');
}
function runCatt(args, timeout = 15000) {
  return new Promise((resolve, reject) => {
    execFile(CATT_BIN, args, {
      timeout,
      maxBuffer: 256 * 1024,
      env: { ...process.env, HOME, PREFIX, PATH: PREFIX + '/bin:/system/bin' },
    }, (error, stdout, stderr) => {
      if (error) return reject(new Error(String(stderr || stdout || error.message).trim()));
      resolve(String(stdout || ''));
    });
  });
}
async function scanCastDevices() {
  const found = new Map();
  for (let attempt = 0; attempt < 2; attempt++) {
    const output = await runCatt(['scan'], 15000);
    for (const line of output.split(/\r?\n/)) {
      const m = line.trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})\s+-\s+(.+?)\s+-\s+(.+)$/);
      if (m) found.set(m[1], { ip:m[1], name:m[2], model:m[3] });
    }
    if (found.size >= 2) break;
  }
  castDeviceCache = found;
  castDeviceCacheAt = Date.now();
  return [...found.values()];
}
async function getCastDevice(ip) {
  await cachedCastDevices();
  return castDeviceCache.get(ip) || null;
}
async function cachedCastDevices() {
  if (castDeviceCacheAt && Date.now() - castDeviceCacheAt < 30000) return [...castDeviceCache.values()];
  if (!castScanPending) castScanPending = scanCastDevices().finally(() => { castScanPending = null; });
  return castScanPending;
}
function mediaUrl(link) {
  if (link.type === 'youtube' && typeof link.id === 'string') return 'https://www.youtube.com/watch?v=' + encodeURIComponent(link.id);
  if (link.type === 'archive' && typeof link.id === 'string' && typeof link.file === 'string') {
    return 'https://archive.org/download/' + encodeURIComponent(link.id) + '/' + link.file.split('/').map(encodeURIComponent).join('/');
  }
  if (link.type === 'audio' && typeof link.url === 'string') return link.url;
  return null;
}
function matchCastContent(contentId) {
  if (typeof contentId !== 'string') return null;
  for (const version of castVersions.values()) {
    for (let linkIndex = 0; linkIndex < version.links.length; linkIndex++) {
      const link = version.links[linkIndex];
      if (mediaUrl(link) === contentId || (link.type === 'youtube' && link.id === contentId)) return { version, linkIndex };
    }
  }
  return null;
}
function castSession(device, info) {
  const playerState = String(info.player_state || '').toUpperCase();
  if (!['PLAYING', 'PAUSED', 'BUFFERING'].includes(playerState)) return null;
  const saved = castSessions[device.ip];
  const version = saved?.contentId === info.content_id && castVersions.get(saved.versionId);
  const match = version?.links?.[saved.linkIndex] ? { version, linkIndex: saved.linkIndex } : matchCastContent(info.content_id);
  if (!match) return null;
  return {
    device,
    versionId: match.version.id,
    linkIndex: match.linkIndex,
    playerState,
    currentTime: Number.isFinite(info.current_time) ? info.current_time : 0,
    duration: Number.isFinite(info.duration) ? info.duration : match.version.duration,
    volume: Number.isFinite(info.volume_level) ? Math.round(info.volume_level * 100) : 100,
    muted: Boolean(info.volume_muted),
  };
}
async function readCastSession(device) {
  const output = await runCatt(['-d', device.ip, 'info', '--json-output'], 12000);
  return castSession(device, JSON.parse(output));
}
async function api(req, res, url) {
  if (url.pathname === '/api/health' && req.method === 'GET') return send(res, 200, { ok:true, version:'1.51.1' });
  if (url.pathname === '/api/shared') {
    if (req.method === 'GET') return send(res, 200, shared);
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'GET, POST' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    if (!Array.isArray(body.ops) || body.ops.length > 500) return send(res, 400, { error:'bad' });
    for (const op of body.ops) {
      if (!op || typeof op.id !== 'string' || op.id.length > 300 || !Number.isFinite(op.at) || op.at <= 0
          || !['favorite', 'position', 'history', 'clearHistory'].includes(op.type)
          || (op.type === 'favorite' && (!sharedKeys.includes(op.key) || typeof op.value !== 'boolean'))
          || (op.type === 'position' && !(op.value === null || (Number.isFinite(op.value) && op.value >= 0 && op.value <= 43200)))) {
        return send(res, 400, { error:'bad' });
      }
    }
    for (const op of body.ops) {
      if (op.type === 'favorite') {
        const group = shared.favorites[op.key] ||= {};
        if (!group[op.id] || group[op.id].at < op.at) group[op.id] = { value:op.value, at:op.at };
      } else if (op.type === 'position') {
        if (!shared.positions[op.id] || shared.positions[op.id].at < op.at) shared.positions[op.id] = { value:op.value, at:op.at };
      } else if (op.type === 'history') {
        const existing = shared.history.find(item => item.id === op.id);
        if (op.at > (shared.clearedAt || 0) && (!existing || existing.at < op.at))
          shared.history = [{ id:op.id, at:op.at }, ...shared.history.filter(item => item.id !== op.id)]
            .sort((a, b) => b.at - a.at).slice(0, 40);
      } else {
        shared.clearedAt = Math.max(shared.clearedAt || 0, op.at);
        shared.history = shared.history.filter(item => item.at > shared.clearedAt);
      }
    }
    try { await persistShared(); return send(res, 200, shared); }
    catch (e) { console.error('Could not save shared library:', e.message); return send(res, 503, { error:'off' }); }
  }
  if (url.pathname === '/api/cast/devices') {
    if (req.method !== 'GET') return send(res, 405, { error:'method' }, { allow:'GET' });
    try { return send(res, 200, { devices: await scanCastDevices() }); }
    catch (e) { console.error('Chromecast scan failed:', e.message); return send(res, 503, { error:'cast_scan_failed' }); }
  }
  if (url.pathname === '/api/cast/status') {
    if (req.method !== 'GET') return send(res, 405, { error:'method' }, { allow:'GET' });
    const ip = url.searchParams.get('device');
    if (ip && !/^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip)) return send(res, 400, { error:'bad' });
    try {
      const devices = ip ? [await getCastDevice(ip)].filter(Boolean) : await cachedCastDevices();
      if (ip && !devices.length) return send(res, 404, { error:'device_not_found' });
      const results = await Promise.allSettled(devices.map(readCastSession));
      if (ip && results[0].status === 'rejected') throw results[0].reason;
      const sessions = results.flatMap((result) => result.status === 'fulfilled' && result.value ? [result.value] : []);
      const recent = Object.values(castSessions).filter(item => item.stopped && castVersions.has(item.versionId))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0] || null;
      return send(res, 200, { devices, sessions, recent });
    } catch (e) {
      console.error('Chromecast status failed:', e.message);
      return send(res, 503, { error:'cast_status_failed' });
    }
  }
  if (url.pathname === '/api/cast/control') {
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'POST' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    const actions = new Set(['pause', 'play', 'stop', 'seek', 'volume']);
    if (typeof body.device !== 'string' || !actions.has(body.action)) return send(res, 400, { error:'bad' });
    if (body.action === 'seek' && (!Number.isFinite(body.value) || body.value < 0 || body.value > 43200)) return send(res, 400, { error:'bad' });
    if (body.action === 'volume' && (!Number.isInteger(body.value) || body.value < 0 || body.value > 100)) return send(res, 400, { error:'bad' });
    try {
      const device = castDeviceCache.get(body.device) || await getCastDevice(body.device);
      if (!device) return send(res, 404, { error:'device_not_found' });
      let beforeStop = null;
      if (body.action === 'stop') {
        try { beforeStop = await readCastSession(device); } catch {}
        const version = castVersions.get(body.versionId);
        if (!beforeStop && version?.links?.[body.linkIndex] && Number.isInteger(body.linkIndex)
            && Number.isFinite(body.currentTime) && body.currentTime >= 0 && body.currentTime <= 43200) {
          beforeStop = { versionId:body.versionId, linkIndex:body.linkIndex, currentTime:body.currentTime,
            duration:Number.isFinite(body.duration) && body.duration > 0 ? body.duration : version.duration };
        }
      }
      const args = ['-d', device.ip, body.action];
      if (body.action === 'seek') args.push(String(Math.floor(body.value)));
      if (body.action === 'volume') args.push(String(body.value));
      await runCatt(args, 15000);
      let saved = true;
      if (body.action === 'stop' && beforeStop) {
        castSessions[device.ip] = { ...castSessions[device.ip], versionId:beforeStop.versionId,
          linkIndex:beforeStop.linkIndex, currentTime:beforeStop.currentTime,
          duration:beforeStop.duration, stopped:true, updatedAt:Date.now(), device };
        try { await persistCast(); } catch (e) { saved = false; console.error('Could not save stopped Cast:', e.message); }
      }
      if (body.action === 'stop' && !beforeStop) saved = false;
      return send(res, 200, { ok:true, saved });
    } catch (e) {
      console.error('Chromecast control failed:', e.message);
      return send(res, 502, { error:'cast_control_failed' });
    }
  }
  if (url.pathname === '/api/cast') {
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'POST' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    if (typeof body.versionId !== 'string' || !Number.isInteger(body.linkIndex) || typeof body.device !== 'string') return send(res, 400, { error:'bad' });
    const volume = body.volume === undefined ? 100 : body.volume;
    const seek = body.seekSeconds === undefined ? 0 : body.seekSeconds;
    if (!Number.isInteger(volume) || volume < 0 || volume > 100 || !Number.isFinite(seek) || seek < 0 || seek > 43200) return send(res, 400, { error:'bad' });
    const version = castVersions.get(body.versionId);
    const link = version?.links?.[body.linkIndex];
    const urlToCast = link && mediaUrl(link);
    if (!version || !urlToCast || !/^https?:$/.test(new URL(urlToCast).protocol)) return send(res, 400, { error:'source_unavailable' });
    try {
      const devices = await scanCastDevices();
      const device = devices.find(d => d.ip === body.device);
      if (!device) return send(res, 404, { error:'device_not_found' });
      const args = ['-d', device.ip, 'cast', '-l', String(version.title || 'Povesteca').slice(0, 120), '-v', String(volume)];
      if (seek > 0) args.push('-t', String(Math.floor(seek)));
      args.push(urlToCast);
      await runCatt(args, 45000);
      try {
        const info = JSON.parse(await runCatt(['-d', device.ip, 'info', '--json-output'], 12000));
        if (info.content_id) {
          castSessions[device.ip] = { contentId: info.content_id, versionId: version.id, linkIndex: body.linkIndex, stopped:false };
          await persistCast();
        }
      } catch (e) { console.error('Could not remember Cast session:', e.message); }
      return send(res, 200, { ok:true, device:{ name:device.name, model:device.model }, title:version.title });
    } catch (e) {
      console.error('Chromecast playback failed:', e.message);
      return send(res, 502, { error:'cast_failed' });
    }
  }
  if (url.pathname !== '/api/ratings') return send(res, 404, { error:'not found' });
  if (req.method === 'GET') return send(res, 200, state.ratings);
  if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'GET, POST' });
  let body;
  try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
  const id = body.id, stars = body.stars;
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,100}$/.test(id) || !Number.isInteger(stars) || stars < 1 || stars > 5) return send(res, 400, { error:'bad' });
  const who = ipKey(req), now = Date.now(), voteKey = who + ':' + id;
  const previousVote = state.votes[voteKey] || 0;
  if (previousVote > now) return send(res, 429, { error:'today' });
  const gap = (state.lastVote[who] || 0) + 20 * 60 * 1000 - now;
  if (gap > 0) return send(res, 429, { error:'wait', retryAfter:Math.ceil(gap / 1000) });
  const current = state.ratings[id] || [0, 0];
  state.ratings[id] = [current[0] + stars, current[1] + 1];
  state.votes[voteKey] = now + 24 * 60 * 60 * 1000;
  state.lastVote[who] = now;
  try { await persist(); } catch (e) { console.error('Could not persist vote:', e); return send(res, 503, { error:'off' }); }
  return send(res, 200, { rating:state.ratings[id] });
}
async function serve(req, res, url) {
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400).end(); return; }
  let file = path.resolve(ROOT, '.' + pathname);
  if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403).end(); return; }
  try {
    let st;
    try { st = await fs.stat(file); } catch {}
    if (!st || !st.isFile()) {
      if (path.extname(pathname)) { res.writeHead(404).end('Not found'); return; }
      file = path.join(ROOT, 'index.html');
      st = await fs.stat(file);
    }
    const ext = path.extname(file).toLowerCase();
    const headers = { 'content-type':MIME[ext] || 'application/octet-stream', 'x-content-type-options':'nosniff', 'referrer-policy':'strict-origin-when-cross-origin', 'cache-control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable' };
    const input = createReadStream(file);
    if (/\bgzip\b/.test(req.headers['accept-encoding'] || '') && !req.headers.range && /^(text\/|application\/(javascript|json|xml))/.test(headers['content-type'])) {
      headers['content-encoding'] = 'gzip';
      res.writeHead(200, headers);
      pipeline(input, createGzip(), res, e => { if (e) console.error('Static response error:', e.message); });
    } else {
      res.writeHead(200, headers);
      pipeline(input, res, e => { if (e) console.error('Static response error:', e.message); });
    }
  } catch (e) { console.error('Static file error:', e.message); if (!res.headersSent) res.writeHead(500).end(); }
}
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  if (url.pathname === '/_vercel/insights/script.js') { res.writeHead(204, { 'cache-control':'no-store' }).end(); return; }
  if (url.pathname.startsWith('/api/')) { api(req, res, url).catch(e => { console.error(e); send(res, 500, { error:'off' }); }); return; }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405, { allow:'GET, HEAD' }).end(); return; }
  serve(req, res, url);
});
server.on('error', e => { console.error('Povesteca server error:', e); process.exitCode = 1; });
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)));
await loadState();
pruneExpiredVotes();
setInterval(pruneExpiredVotes, 60 * 60 * 1000).unref();
server.listen(PORT, HOST, () => console.log('Povesteca listening on http://' + HOST + ':' + PORT));
