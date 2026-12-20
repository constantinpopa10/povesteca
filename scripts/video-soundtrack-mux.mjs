import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { VIDEO_MAX_CLIP_BYTES } from '../src/video-models.js';

// Probe before spending on either video or audio. The process never receives URLs or shell text.
export function soundtrackMuxAvailable() {
  const result = spawnSync('ffmpeg', ['-version'], { stdio:'ignore', timeout:5000 });
  return !result.error && result.status === 0;
}

export async function muxVideoSoundtracks(video, tracks, { signal, spawnProcess = spawn } = {}) {
  if (signal?.aborted) return { error:'cancelled' };
  if (!Buffer.isBuffer(video) || !video.length || !tracks.length
      || tracks.some(track => !Buffer.isBuffer(track) || !track.length)) return { error:'invalid_video' };
  // MP4 metadata may be at the end of the file. Serve it from memory over a private,
  // short-lived loopback endpoint with Range support instead of a non-seekable pipe.
  const token = `/${randomUUID()}`;
  const server = createServer((req, res) => {
    if (req.url !== token || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404).end(); return; }
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
    const start = range ? Number(range[1]) : 0;
    const end = range && range[2] ? Math.min(Number(range[2]), video.length - 1) : video.length - 1;
    if (start >= video.length || end < start) {
      res.writeHead(416, { 'content-range':`bytes */${video.length}` }).end(); return;
    }
    const headers = { 'content-type':'video/mp4', 'accept-ranges':'bytes', 'content-length':end - start + 1 };
    if (range) headers['content-range'] = `bytes ${start}-${end}/${video.length}`;
    res.writeHead(range ? 206 : 200, headers);
    res.end(req.method === 'HEAD' ? undefined : video.subarray(start, end + 1));
  });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  } catch { return { error:'soundtrack_mux_unavailable' }; }
  const port = server.address().port;
  const args = ['-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'http,tcp',
    '-i', `http://127.0.0.1:${port}${token}`];
  for (let i = 0; i < tracks.length; i++) args.push('-protocol_whitelist', 'pipe', '-i', `pipe:${i + 3}`);
  const audio = tracks.map((_, i) => `[${i + 1}:a]apad[a${i}]`).join(';');
  const filter = tracks.length === 1 ? `${audio};[a0]anull[out]`
    : `${audio};${tracks.map((_, i) => `[a${i}]`).join('')}amix=inputs=${tracks.length}:duration=longest[out]`;
  args.push('-filter_complex', filter, '-map', '0:v:0', '-map', '[out]', '-c:v', 'copy',
    '-c:a', 'aac', '-shortest', '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1');
  return new Promise(resolve => {
    let child;
    try { child = spawnProcess('ffmpeg', args, { stdio:['ignore', 'pipe', 'ignore', ...tracks.map(() => 'pipe')] }); }
    catch { server.close(); resolve({ error:'soundtrack_mux_unavailable' }); return; }
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill(); }, 120000);
    const abort = () => child.kill();
    signal?.addEventListener('abort', abort, { once:true });
    child.stdout.on('data', chunk => {
      size += chunk.length;
      if (size > VIDEO_MAX_CLIP_BYTES) { tooLarge = true; child.kill(); }
      else chunks.push(chunk);
    });
    tracks.forEach((input, i) => {
      const pipe = child.stdio[i + 3];
      pipe.on('error', () => {});
      pipe.end(input);
    });
    child.on('error', () => finish({ error:'soundtrack_mux_unavailable' }));
    child.on('close', code => finish(signal?.aborted ? { error:'cancelled' }
      : tooLarge ? { error:'video_too_large' }
        : timedOut ? { error:'soundtrack_mux_timeout' }
        : code === 0 && size ? { bytes:Buffer.concat(chunks, size), contentType:'video/mp4' }
          : { error:'soundtrack_mux_failed' }));
    let done = false;
    function finish(result) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      server.close();
      resolve(result);
    }
    if (signal?.aborted) abort();
  });
}
