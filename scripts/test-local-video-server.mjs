import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_AI_SETTINGS } from './ai-settings.mjs';

// Isolated server and in-process fakes only: no provider or FFmpeg process is invoked.
const tempRoot = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Temp', 'opencode');
await mkdir(tempRoot, { recursive:true });
const dir = await mkdtemp(path.join(tempRoot, 'local-video-server-'));
const stories = JSON.parse(await readFile('catalog/stories.json', 'utf8'));
const versions = JSON.parse(await readFile('catalog/versions.json', 'utf8'));
const storyIds = new Set(stories.map(item => item.id));
const version = versions.find(item => storyIds.has(item.storyId));
const storyId = version.storyId;
const styleId = 'pixel';
const transcript = 'Copilul găsește o comoară lângă un stejar bătrân și se întoarce acasă vesel, unde este așteptat.';
const stateFile = path.join(dir, 'mock-state.json');
const logFile = path.join(dir, 'mock-log.jsonl');
const hook = path.join(dir, 'mock-hook.mjs');
const setState = state => writeFile(stateFile, JSON.stringify(state));
await setState({ online:false, mode:'success' });
await writeFile(hook, String.raw`
import fs, { appendFileSync, readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';

const state = () => JSON.parse(readFileSync(process.env.TEST_STATE, 'utf8'));
const log = entry => appendFileSync(process.env.TEST_LOG, JSON.stringify(entry) + '\n');
const originalRename = fs.promises.rename;
let failCommitOnce = true;
let heldLast = false, heldDelete = false, failedRaceCommit = false;
fs.promises.rename = async (from, to) => {
  if (state().mode === 'race' && String(to).endsWith('videos.json')) {
    const data = JSON.parse(readFileSync(from, 'utf8'));
    const variants = Object.values(data)[0];
    const pixel = variants?.pixel;
    if (!heldLast && variants?.animatie && pixel?.status === 'generating'
        && pixel.previousVideo && pixel.clips?.length === 2 && pixel.clips.every(clip => clip.file)) {
      heldLast = true;
      log({ kind:'race-last-held' });
      while (state().holdLast) await new Promise(resolve => setTimeout(resolve, 10));
    } else if (heldLast && !heldDelete && !variants?.animatie && pixel?.status === 'generating'
        && pixel.previousVideo && pixel.clips?.length === 2 && pixel.clips.every(clip => clip.file)) {
      heldDelete = true;
      log({ kind:'race-delete-held' });
      while (state().holdDelete) await new Promise(resolve => setTimeout(resolve, 10));
    } else if (heldDelete && !failedRaceCommit && pixel?.status === 'complete' && !pixel.previousVideo) {
      failedRaceCommit = true;
      log({ kind:'race-commit-failure' });
      throw Object.assign(new Error('simulated racing commit failure'), { code:'EIO' });
    }
  }
  if (state().mode === 'fail-commit' && failCommitOnce && String(to).endsWith('videos.json')) {
    const data = JSON.parse(readFileSync(from, 'utf8'));
    const video = Object.values(data).flatMap(variants => Object.values(variants))[0];
    if (video?.status === 'complete' && !video.previousVideo && !video.error) {
      failCommitOnce = false;
      log({ kind:'persist-failure' });
      throw Object.assign(new Error('simulated commit failure'), { code:'EIO' });
    }
  }
  return originalRename(from, to);
};
const originalSpawn = childProcess.spawn;
const originalSpawnSync = childProcess.spawnSync;
let outputCount = 0;
childProcess.spawnSync = (command, ...args) =>
  command === 'ffmpeg' ? { status:0 } : originalSpawnSync(command, ...args);
childProcess.spawn = (command, args, options) => {
  if (command !== 'ffmpeg') return originalSpawn(command, args, options);
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stdio = options.stdio.map((entry, index) => index >= 3 ? new PassThrough() : index === 1 ? child.stdout : null);
  child.kill = () => child.emit('close', 1);
  let pending = child.stdio.length - 3;
  for (const stream of child.stdio.slice(3)) {
    stream.resume();
    stream.on('finish', () => {
      if (--pending) return;
      outputCount++;
      const tag = state().outputTag || 'result-' + outputCount;
      log({ kind:'mux', tag, tracks:child.stdio.length - 3, mix:args.some(arg => arg.includes('amix=inputs=2')) });
      const bytes = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'),
        Buffer.from(tag.padEnd(12, '.'))]);
      child.stdout.end(bytes);
      child.stdout.on('end', () => child.emit('close', 0));
    });
  }
  return child;
};
syncBuiltinESMExports();

const waitForAbort = signal => new Promise((resolve, reject) => {
  if (signal.aborted) return reject(new DOMException('Aborted', 'AbortError'));
  signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once:true });
});
let jobId;
let heldPreflight = false;
globalThis.fetch = async (input, options = {}) => {
  const url = typeof input === 'string' ? input : input.url;
  if (url.startsWith('http://127.0.0.1:8188/object_info/')) {
    log({ kind:'local-check' });
    if (state().mode === 'hold-preflight') {
      if (!heldPreflight) { heldPreflight = true; log({ kind:'preflight-held' }); }
      while (state().hold) await new Promise(resolve => setTimeout(resolve, 10));
    }
    if (!state().online) throw new TypeError('local offline');
    const node = decodeURIComponent(new URL(url).pathname.split('/').pop());
    const required = node === 'UNETLoader' ? { unet_name:[['wan2.1_t2v_1.3B_fp16.safetensors']] }
      : node === 'CLIPLoader' ? { clip_name:[['umt5_xxl_fp8_e4m3fn_scaled.safetensors']], type:[['wan']] }
      : node === 'VAELoader' ? { vae_name:[['wan_2.1_vae.safetensors']] } : {};
    return Response.json({ [node]:{ input:{ required } } });
  }
  if (url === 'https://gen.pollinations.ai/audio/models?reliability=all') {
    return Response.json(['example/music', 'example/effects'].map(name => ({
      name, title:name, input_modalities:['text'], output_modalities:['audio'],
      supported_endpoints:['/audio/{text}'], min_duration:1, max_duration:30,
      pricing:{ completionAudioSeconds:'0.01' },
    })));
  }
  if (url === 'https://integrate.api.nvidia.com/v1/chat/completions') {
    const body = JSON.parse(options.body);
    const count = Number(/exact (\d+)/.exec(body.messages[0].content)[1]);
    log({ kind:'script', count });
    if (state().mode === 'fail-script') return new Response('', { status:503 });
    return Response.json({ choices:[{ finish_reason:'stop', message:{ content:JSON.stringify({
      scenes:Array.from({ length:count }, (_, index) => ({ text:'Scena ' + (index + 1), visual:'Scene ' + (index + 1) })),
    }) } }] });
  }
  if (url === 'http://127.0.0.1:8188/prompt') {
    const body = JSON.parse(options.body);
    jobId = body.prompt_id;
    log({ kind:'video', frames:body.prompt['7'].inputs.length });
    return Response.json({ prompt_id:jobId });
  }
  if (url.startsWith('http://127.0.0.1:8188/history/'))
    return Response.json({ [jobId]:{ status:{ completed:true },
      outputs:{ 10:{ images:[{ filename:'clip.mp4', type:'output' }] } } } });
  if (url.startsWith('http://127.0.0.1:8188/view?'))
    return new Response(Buffer.from('video'), { headers:{ 'content-type':'video/mp4' } });
  if (url.startsWith('https://gen.pollinations.ai/audio/')) {
    const parsed = new URL(url);
    const prompt = decodeURIComponent(parsed.pathname);
    const model = parsed.searchParams.get('model');
    log({ kind:'audio', model, duration:parsed.searchParams.get('duration'), second:prompt.includes('Scene 2') });
    if (prompt.includes('Scene 2') && state().mode === 'fail') return new Response('', { status:503 });
    if (prompt.includes('Scene 2') && state().mode === 'cancel') await waitForAbort(options.signal);
    return new Response(Buffer.from('audio'), { headers:{ 'content-type':'audio/mpeg' } });
  }
  if (url.startsWith('http://127.0.0.1:9/')) throw new TypeError('catalog offline');
  throw new Error('Unexpected mocked request: ' + url);
};
`);

const port = 27000 + Math.floor(Math.random() * 10000);
const env = {
  ...process.env, TEST_STATE:stateFile, TEST_LOG:logFile,
  NVIDIA_API_KEY:'test-key', POLLINATIONS_AI:'test-key',
  CLOUDFLARE_API_TOKEN:'', CLOUDFLARE_ACCOUNT_ID:'', EDEN_AI:'', MINIMAX_API_KEY:'',
  POLLINATIONS_VIDEO_MODELS_URL:'http://127.0.0.1:9/video/models',
  NODE_OPTIONS:[process.env.NODE_OPTIONS, `--import=${pathToFileURL(hook).href}`].filter(Boolean).join(' '),
  POVESTECA_PORT:String(port), POVESTECA_DATA_DIR:dir, POVESTECA_ADMIN_PASSWORD:'test-password',
  POVESTECA_ROOT:path.resolve('dist'), POVESTECA_CATALOG:path.resolve('catalog/versions.json'),
  POVESTECA_STORIES:path.resolve('catalog/stories.json'),
};
const server = spawn(process.execPath, ['scripts/povesteca-server.mjs'], { env, stdio:['ignore', 'ignore', 'pipe'] });
let stderr = '';
server.stderr.on('data', chunk => { stderr += chunk; });
const base = `http://127.0.0.1:${port}`;
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const post = body => fetch(base + '/api/videos', {
  method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify(body),
});
const readVideo = async (style = styleId) =>
  (await (await fetch(base + `/api/videos?story=${storyId}&style=${style}`)).json()).video;
const waitFor = async (label, predicate, style = styleId) => {
  for (let i = 0; i < 250; i++) {
    const value = await readVideo(style);
    if (predicate(value)) return value;
    await delay(40);
  }
  assert.fail('Timed out waiting for ' + label + ': ' + JSON.stringify(await readVideo(style)));
};
const log = async () => {
  try { return (await readFile(logFile, 'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse); }
  catch (error) { if (error.code === 'ENOENT') return []; throw error; }
};
const waitLog = async kind => {
  for (let i = 0; i < 250; i++) {
    if ((await log()).some(entry => entry.kind === kind)) return;
    await delay(40);
  }
  assert.fail('Timed out waiting for log event ' + kind);
};
const files = async () => (await readdir(path.join(dir, 'story-videos'))).sort();
const waitFiles = async expected => {
  for (let i = 0; i < 100; i++) {
    const found = await files();
    if (JSON.stringify(found) === JSON.stringify(expected)) return;
    await delay(40);
  }
  assert.deepEqual(await files(), expected);
};
const job = { storyId, versionId:version.id, styleId, transcript, confirmed:true };
const regenerate = async () => {
  for (let i = 0; i < 100; i++) {
    const response = await post({ ...job, action:'regenerate' });
    if (response.status !== 409) return response;
    await delay(20);
  }
  assert.fail('Previous replacement did not finish cleanup');
};

try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(base + '/api/health')).ok) { ready = true; break; } } catch {}
    await delay(50);
  }
  assert.ok(ready, `Server failed to start: ${stderr}`);

  // Cloud estimate must not consult even an offline local service or soundtrack catalog.
  const cloudEstimate = await fetch(base + '/api/videos/estimate');
  assert.equal(cloudEstimate.status, 200);
  assert.equal((await log()).filter(entry => entry.kind === 'local-check').length, 0);

  const login = await fetch(base + '/api/admin/login', {
    method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ password:'test-password' }),
  });
  const token = (await login.json()).token;
  const settings = { ...DEFAULT_AI_SETTINGS, videoProvider:'comfyui', videoModel:'wan-2.1-t2v-1.3b',
    videoSeconds:10, videoSoundtrack:{
      music:{ enabled:true, provider:'pollinations', model:'example/music' },
      effects:{ enabled:true, provider:'pollinations', model:'example/effects' },
    } };
  const saved = await fetch(base + '/api/admin/ai-settings', {
    method:'POST', headers:{ authorization:`Bearer ${token}`, 'content-type':'application/json' },
    body:JSON.stringify(settings),
  });
  assert.equal(saved.status, 200);

  const offline = await (await fetch(base + '/api/videos/estimate')).json();
  assert.equal(offline.configured, false);
  await setState({ online:true, mode:'success' });
  const online = await (await fetch(base + '/api/videos/estimate')).json();
  assert.equal(online.configured, true, 'availability recovers immediately without waiting for the cloud cache');
  assert.equal(online.clipSeconds, 81 / 16);
  assert.equal(online.clips, 2);
  assert.equal(online.estimatedUsd, 0.24);

  assert.equal((await post(job)).status, 202);
  const original = await waitFor('first complete local video', video => video?.status === 'complete');
  assert.equal(original.clips.length, 2);
  const originalUrls = original.clips.map(clip => clip.url);
  const originalFiles = await files();
  let calls = await log();
  assert.equal(calls.filter(entry => entry.kind === 'video').length, 2);
  assert.deepEqual(calls.filter(entry => entry.kind === 'audio').map(entry => entry.model),
    ['example/music', 'example/effects', 'example/music', 'example/effects']);
  assert.ok(calls.filter(entry => entry.kind === 'audio').every(entry => entry.duration === '6'));
  assert.ok(calls.filter(entry => entry.kind === 'mux').every(entry => entry.tracks === 2 && entry.mix));

  await setState({ online:true, mode:'fail-script' });
  assert.equal((await regenerate()).status, 202);
  const scriptFailed = await waitFor('script failure and restoration',
    video => video?.status === 'complete' && video.error === 'provider_unavailable');
  assert.deepEqual(scriptFailed.clips.map(clip => clip.url), originalUrls);
  await waitFiles(originalFiles);

  await setState({ online:true, mode:'fail' });
  assert.equal((await regenerate()).status, 202);
  const failed = await waitFor('failed replacement and restoration',
    video => video?.status === 'complete' && video.error === 'soundtrack_generation_failed');
  assert.deepEqual(failed.clips.map(clip => clip.url), originalUrls);
  await waitFiles(originalFiles);
  for (const url of originalUrls) assert.equal((await fetch(base + url)).status, 200);

  await setState({ online:true, mode:'cancel' });
  assert.equal((await regenerate()).status, 202);
  const active = await waitFor('second replacement clip', video => video?.status === 'generating'
    && video.currentClip === 2);
  assert.ok(active.clips[0].url, 'the first replacement clip was staged');
  for (const url of originalUrls) assert.equal((await fetch(base + url)).status, 200);
  const snapshot = JSON.parse(await readFile(path.join(dir, 'videos.json'), 'utf8'));
  assert.equal(snapshot[storyId][styleId].previousVideo.status, 'complete');
  assert.equal((await post({ storyId, versionId:version.id, styleId, action:'cancel' })).status, 202);
  const cancelled = await waitFor('cancelled replacement and restoration',
    video => video?.status === 'complete' && video.error === 'cancelled');
  assert.deepEqual(cancelled.clips.map(clip => clip.url), originalUrls);
  await waitFiles(originalFiles);
  for (const url of originalUrls) assert.equal((await fetch(base + url)).status, 200);

  await setState({ online:true, mode:'fail-commit' });
  assert.equal((await regenerate()).status, 202);
  const commitFailed = await waitFor('failed commit and restoration',
    video => video?.status === 'complete' && video.error === 'provider_unavailable');
  assert.deepEqual(commitFailed.clips.map(clip => clip.url), originalUrls);
  await waitFiles(originalFiles);
  assert.ok((await log()).some(entry => entry.kind === 'persist-failure'));
  const restoredOnDisk = JSON.parse(await readFile(path.join(dir, 'videos.json'), 'utf8'))[storyId][styleId];
  assert.deepEqual(restoredOnDisk.clips.map(clip => clip.file.slice('asset:'.length)),
    originalUrls.map(url => url.split('/').pop()));

  await setState({ online:true, mode:'success' });
  assert.equal((await regenerate()).status, 202);
  const replaced = await waitFor('successful replacement', video => video?.status === 'complete'
    && video.error === null && video.clips[0]?.url !== originalUrls[0]);
  assert.equal(replaced.clips.length, 2);
  await waitFiles(replaced.clips.map(clip => clip.url.split('/').pop()).sort());
  const replacementTag = (await log()).filter(entry => entry.kind === 'mux').slice(-2)[0].tag;
  await setState({ online:true, mode:'fail' });
  const partialJob = { ...job, styleId:'acuarela' };
  assert.equal((await post(partialJob)).status, 202);
  const partial = await waitFor('partial video', video => video?.status === 'failed', 'acuarela');
  assert.ok(partial.clips[0].url);
  await setState({ online:true, mode:'fail-script' });
  let partialRestart;
  for (let i = 0; i < 100; i++) {
    partialRestart = await post({ ...partialJob, action:'regenerate' });
    if (partialRestart.status !== 409) break;
    await delay(20);
  }
  assert.equal(partialRestart.status, 202);
  const restoredPartial = await waitFor('partial video restoration',
    video => video?.status === 'failed' && video.error === 'provider_unavailable', 'acuarela');
  assert.equal(restoredPartial.clips[0].url, partial.clips[0].url);
  assert.equal((await fetch(base + partial.clips[0].url)).status, 200);

  // Two videos share a clip. Queue deletion of one between the other's last staged write
  // and its final failing commit, forcing cleanup to run while previousVideo is absent.
  await setState({ online:true, mode:'success', outputTag:replacementTag });
  const sharedJob = { ...job, styleId:'animatie' };
  assert.equal((await post(sharedJob)).status, 202);
  const shared = await waitFor('shared clip', video => video?.status === 'complete', 'animatie');
  assert.equal(shared.clips[0].url, replaced.clips[0].url);
  await setState({ online:true, mode:'race', holdLast:true, holdDelete:true });
  assert.equal((await regenerate()).status, 202);
  await waitLog('race-last-held');
  const deletion = post({ storyId, versionId:version.id, styleId:'animatie', action:'delete' });
  await waitFor('shared video deletion queued', video => video === null, 'animatie');
  await setState({ online:true, mode:'race', holdLast:false, holdDelete:true });
  await waitLog('race-delete-held');
  await waitFor('replacement awaiting final commit', video => video?.status === 'complete'
    && video.clips[0]?.url !== replaced.clips[0].url);
  await setState({ online:true, mode:'race', holdLast:false, holdDelete:false });
  assert.equal((await deletion).status, 200);
  await waitLog('race-commit-failure');
  const raceRestored = await waitFor('shared clip restored after failed commit',
    video => video?.status === 'complete' && video.error === 'provider_unavailable');
  assert.deepEqual(raceRestored.clips.map(clip => clip.url), replaced.clips.map(clip => clip.url));
  assert.equal((await fetch(base + replaced.clips[0].url)).status, 200,
    'concurrent cleanup must not delete the shared previous clip');
  // A delete cannot pass a regeneration reserved before asynchronous model discovery.
  await setState({ online:true, mode:'hold-preflight', hold:true });
  let reservedRegeneration;
  for (let i = 0; i < 100; i++) {
    reservedRegeneration = post({ ...job, action:'regenerate' });
    const outcome = await Promise.race([
      reservedRegeneration.then(response => ({ response })),
      waitLog('preflight-held').then(() => ({ held:true })),
    ]);
    if (outcome.held) break;
    assert.equal(outcome.response.status, 409);
    await delay(20);
  }
  await waitLog('preflight-held');
  const blockedDelete = await post({ storyId, versionId:version.id, styleId, action:'delete' });
  assert.equal(blockedDelete.status, 409);
  assert.equal((await blockedDelete.json()).error, 'video_generating');
  await setState({ online:true, mode:'success' });
  assert.equal((await reservedRegeneration).status, 202);
  const finalReplacement = await waitFor('reserved regeneration', video => video?.status === 'complete'
    && video.error === null && video.clips[0]?.url !== replaced.clips[0].url);
  assert.equal((await fetch(base + finalReplacement.clips[0].url)).status, 200);
  calls = await log();
  assert.ok(calls.filter(entry => entry.kind === 'local-check').length > 2);
  console.log('Local video server: mocked wiring, availability, replacement, failure and cancellation passed.');
} finally {
  server.kill();
  await new Promise(resolve => {
    if (server.exitCode !== null) return resolve();
    server.once('exit', resolve);
    setTimeout(resolve, 3000);
  });
  await rm(dir, { recursive:true, force:true });
}
