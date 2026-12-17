import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { DEFAULT_AI_SETTINGS } from './ai-settings.mjs';
import {
  CLOUDFLARE_VIDEO_MODELS, DEFAULT_VIDEO_MODEL, EDENAI_VIDEO_MODELS, MINIMAX_VIDEO_MODELS,
  POLLINATIONS_VIDEO_MODELS, STATIC_VIDEO_MODELS,
} from '../src/video-models.js';
import { DEFAULT_VIDEO_STYLE, getVideoStyle } from '../src/video-styles.js';

// An isolated server with temporary data. Every provider answer is simulated, so no video is generated.
const tempRoot = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'Temp', 'opencode');
await mkdir(tempRoot, { recursive:true });
const dir = await mkdtemp(path.join(tempRoot, 'story-video-test-'));
const versions = JSON.parse(await readFile(path.resolve('catalog/versions.json'), 'utf8'));
const stories = JSON.parse(await readFile(path.resolve('catalog/stories.json'), 'utf8'));
const storyIds = new Set(stories.map(story => story.id));
const version = versions.find(item => storyIds.has(item.storyId));
assert.ok(version, 'Need a catalog recording whose story exists');
const storyId = version.storyId;
const styleId = 'pixel';
const transcript = 'Copilul găsește o comoară lângă un stejar bătrân și se întoarce acasă vesel, iar mama îl așteaptă la ușă.';

// The simulated providers: the text model answers with one scene per clip and the video model with
// a 24-byte MP4 whose bytes differ per clip. A transcript marked "slow-script" delays the text
// answer, and one marked "slow-clip" delays the last clip once, so a run can be watched and cancelled.
const catalogUrl = 'http://127.0.0.1:9/video/models';
const providerHook = path.join(dir, 'mock-provider.mjs');
await writeFile(providerHook, String.raw`
import { appendFileSync } from 'node:fs';
import path from 'node:path';

const logFile = path.join(process.env.POVESTECA_DATA_DIR, 'requests.log');
const record = entry => appendFileSync(logFile, JSON.stringify(entry) + '\n');
let clipCount = 0;
let slowClipUsed = false;
const wait = (ms, signal) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
  const abort = () => { clearTimeout(timer); reject(new DOMException('Aborted', 'AbortError')); };
  const timer = setTimeout(() => { signal?.removeEventListener('abort', abort); resolve(); }, ms);
  signal?.addEventListener('abort', abort, { once:true });
});

globalThis.fetch = async (input, options = {}) => {
  const url = typeof input === 'string' ? input : input?.url;
  const signal = options.signal;
  if (url === process.env.POVESTECA_VIDEO_CATALOG_URL) throw new TypeError('fetch failed');
  if (url === 'https://integrate.api.nvidia.com/v1/chat/completions') {
    const body = JSON.parse(options.body);
    const count = Number(/exact (\d+)/.exec(body.messages[0].content)?.[1]);
    const context = body.messages[1].content;
    record({ kind:'text', count });
    if (context.includes('slow-script')) await wait(1500, signal);
    const slowClip = context.includes('slow-clip');
    const scenes = Array.from({ length:count }, (_, index) => ({
      text:'Scena ' + (index + 1),
      visual:'Scene ' + (index + 1) + (slowClip && index === count - 1 ? ' slow-clip' : ''),
    }));
    return Response.json({
      choices:[{ finish_reason:'stop', message:{ content:JSON.stringify({ continuity:'A child with a red scarf.', scenes }) } }],
    });
  }
  if (url.startsWith('https://gen.pollinations.ai/video/')) {
    clipCount += 1;
    record({ kind:'clip', url });
    if (url.includes('slow-clip') && !slowClipUsed) {
      slowClipUsed = true;
      await wait(30000, signal);
    }
    const bytes = Buffer.concat([
      Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'),
      Buffer.from(('clip-' + clipCount).padEnd(12, '.')),
    ]);
    return new Response(bytes, { status:200, headers:{ 'content-type':'video/mp4' } });
  }
  throw new Error('Unexpected network request in the story video test: ' + url);
};
`);

const port = 27000 + Math.floor(Math.random() * 10000);
const env = {
  ...process.env,
  NVIDIA_API_KEY:'test-key', POLLINATIONS_AI:'test-key',
  CLOUDFLARE_API_TOKEN:'', CLOUDFLARE_ACCOUNT_ID:'', EDEN_AI:'', MINIMAX_API_KEY:'', DEEPSEEK_API_KEY:'',
  PUTER_AUTH_TOKEN:'', PUTER_JS:'',
  // The public video catalog is unreachable, so the built-in list is used.
  POLLINATIONS_VIDEO_MODELS_URL:catalogUrl, POVESTECA_VIDEO_CATALOG_URL:catalogUrl,
  NODE_OPTIONS:[process.env.NODE_OPTIONS, `--import=${pathToFileURL(providerHook).href}`].filter(Boolean).join(' '),
  POVESTECA_PORT:String(port), POVESTECA_DATA_DIR:dir, POVESTECA_ADMIN_PASSWORD:'test-password',
  POVESTECA_ROOT:path.resolve('dist'),
  POVESTECA_CATALOG:path.resolve('catalog/versions.json'),
  POVESTECA_STORIES:path.resolve('catalog/stories.json'),
};
const server = spawn(process.execPath, ['scripts/povesteca-server.mjs'], { env, stdio:['ignore', 'ignore', 'pipe'] });
let stderr = '';
server.stderr.on('data', chunk => { stderr += chunk; });
const base = `http://127.0.0.1:${port}`;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const post = (body, headers = {}) => fetch(base + '/api/videos', {
  method:'POST', headers:{ 'content-type':'application/json', ...headers }, body:JSON.stringify(body),
});
const readVideo = async (style = styleId) =>
  (await fetch(`${base}/api/videos?story=${storyId}&style=${style}`)).json();
const waitFor = async (label, predicate, style = styleId, timeoutMs = 20000) => {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const { video } = await readVideo(style);
    if (predicate(video)) return video;
    if (Date.now() > deadline) assert.fail(`Timed out waiting for ${label}: ${JSON.stringify(video)}`);
    await wait(50);
  }
};
const requests = async () => (await readFile(path.join(dir, 'requests.log'), 'utf8'))
  .split('\n').filter(Boolean).map(line => JSON.parse(line));
const expectError = async (body, status, error) => {
  const response = await post(body);
  assert.equal(response.status, status, `${error} for ${JSON.stringify(body)}`);
  assert.equal((await response.json()).error, error);
};
const storedFiles = async () => (await readdir(path.join(dir, 'story-videos'))).sort();

try {
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt++) {
    try { if ((await fetch(base + '/api/health')).ok) { ready = true; break; } } catch {}
    await wait(100);
  }
  assert.ok(ready, `Isolated server did not start: ${stderr}`);

  // --- the estimate shown before anything is generated ---
  const model = POLLINATIONS_VIDEO_MODELS.find(item => item.id === DEFAULT_VIDEO_MODEL);
  assert.deepEqual(await (await fetch(base + '/api/videos/estimate')).json(), {
    provider:'pollinations', model:DEFAULT_VIDEO_MODEL, modelName:model.name, resolution:'720p',
    requestedSeconds:5, clips:1, clipSeconds:5, totalSeconds:5, usdPerClip:0.47, estimatedUsd:0.47,
    exact:true, configured:true, sound:'requested',
  });
  const long = await (await fetch(base + '/api/videos/estimate?seconds=30')).json();
  assert.deepEqual([long.requestedSeconds, long.clips, long.clipSeconds, long.totalSeconds,
    long.usdPerClip, long.estimatedUsd, long.exact], [30, 2, 15, 30, 1.41, 2.82, true]);
  for (const seconds of ['0', '61', 'abc', '5.5', ''])
    assert.equal((await fetch(base + '/api/videos/estimate?seconds=' + seconds)).status, 400,
      `seconds=${seconds} is refused`);

  // --- what the endpoint refuses ---
  assert.deepEqual(await (await fetch(base + '/api/videos')).json(), { videos:[] });
  assert.deepEqual(await (await fetch(base + `/api/videos?story=${storyId}`)).json(), { video:null, videos:{} });
  await expectError({ versionId:version.id, confirmed:true }, 400, 'bad');
  await expectError({ storyId:'no-such-story', versionId:version.id, confirmed:true }, 404, 'not_found');
  await expectError({ storyId, versionId:'no-such-version', confirmed:true }, 404, 'not_found');
  await expectError({ storyId, versionId:version.id, styleId:'minecraft', confirmed:true }, 400, 'bad_style');
  await expectError({ storyId, versionId:version.id, action:'explode', confirmed:true }, 400, 'bad');
  await expectError({ storyId, versionId:version.id, transcript }, 400, 'confirmation_required');
  await expectError({ storyId, versionId:version.id, confirmed:true }, 422, 'transcription_required');
  await expectError({ storyId, versionId:version.id, confirmed:true, transcript:'scurt' }, 422, 'transcription_required');
  await expectError({ storyId, versionId:version.id, action:'cancel' }, 409, 'video_not_generating');
  await expectError({ storyId, versionId:version.id, action:'delete' }, 404, 'not_found');

  // --- one clip, with the script stage slow enough to be seen ---
  const firstTranscript = transcript + ' slow-script';
  const started = await post({ storyId, versionId:version.id, styleId, confirmed:true, transcript:firstTranscript });
  assert.equal(started.status, 202);
  const startedVideo = (await started.json()).video;
  assert.equal(startedVideo.status, 'generating');
  assert.equal(startedVideo.phase, 'script');
  assert.equal(startedVideo.currentClip, null);
  assert.equal(startedVideo.styleId, styleId);
  assert.ok(Math.abs(startedVideo.serverTime - Date.now()) < 10000, 'the answer carries the server clock');
  const writing = await waitFor('the first script attempt', video => video.attempt === 1);
  assert.equal(writing.status, 'generating');
  assert.equal(writing.phase, 'script');
  assert.equal(writing.totalAttempts, DEFAULT_AI_SETTINGS.comicRetries + 2);
  assert.equal(writing.currentClip, null);
  assert.ok(writing.timing.startedAt > 0);
  assert.equal(writing.timing.scriptStartedAt, writing.timing.startedAt);
  assert.equal(writing.timing.scriptFinishedAt, null);
  assert.equal(writing.timing.clipsStartedAt, null);
  assert.equal(writing.timing.finishedAt, null);
  assert.ok(writing.logs.some(entry => entry.stage === 'text_generation' && entry.attempt === 1));

  const complete = await waitFor('the first video', video => video.status === 'complete');
  assert.equal(complete.phase, 'complete');
  assert.equal(complete.error, null);
  assert.equal(complete.currentClip, null);
  assert.equal(complete.provider, 'pollinations');
  assert.equal(complete.model, DEFAULT_VIDEO_MODEL);
  assert.equal(complete.resolution, '720p');
  assert.equal(complete.textProvider, 'nvidia');
  assert.equal(complete.textModel, DEFAULT_AI_SETTINGS.textModel);
  assert.equal(complete.requestedSeconds, 5);
  assert.deepEqual(complete.plan, { clips:1, clipSeconds:5, totalSeconds:5, estimatedUsd:0.47 });
  assert.equal(complete.estimatedUsd, 0.47);
  assert.equal(complete.continuity, 'A child with a red scarf.');
  assert.deepEqual(complete.scenes, [{ text:'Scena 1', visual:'Scene 1' }]);
  assert.equal(complete.clips.length, 1);
  const [clip] = complete.clips;
  assert.equal(clip.index, 0);
  assert.equal(clip.text, 'Scena 1');
  assert.equal(clip.seconds, 5);
  assert.equal(clip.status, 'ready');
  assert.equal(clip.bytes, 24);
  assert.match(clip.url, /^\/api\/story-videos\/[a-f0-9]{64}\.mp4$/);
  assert.equal(clip.file, undefined, 'the stored reference is not sent to the client');
  assert.ok(clip.prompt.startsWith(getVideoStyle(styleId).videoPrompt), 'the chosen style leads the prompt');
  assert.ok(clip.prompt.includes('Scene 1') && clip.prompt.includes('A child with a red scarf.'));
  const timing = complete.timing;
  assert.ok(timing.startedAt > 0 && timing.scriptStartedAt === timing.startedAt);
  assert.ok(timing.scriptFinishedAt >= timing.scriptStartedAt);
  assert.equal(timing.clipsStartedAt, timing.scriptFinishedAt);
  assert.ok(timing.finishedAt >= timing.clipsStartedAt);
  assert.ok(complete.serverTime >= timing.finishedAt);
  assert.ok(clip.startedAt >= timing.clipsStartedAt && clip.finishedAt >= clip.startedAt);
  assert.deepEqual((await requests()).map(item => item.kind), ['text', 'clip']);
  const stored = JSON.parse(await readFile(path.join(dir, 'videos.json'), 'utf8'));
  assert.match(stored[storyId][styleId].clips[0].file, /^asset:[a-f0-9]{64}\.mp4$/);
  const savedTranscripts = JSON.parse(await readFile(path.join(dir, 'transcripts.json'), 'utf8'));
  assert.equal(savedTranscripts[version.id].transcript, firstTranscript);

  // --- the clip file ---
  const file = await fetch(base + clip.url);
  assert.equal(file.status, 200);
  assert.equal(file.headers.get('content-type'), 'video/mp4');
  assert.equal(file.headers.get('accept-ranges'), 'bytes');
  assert.equal((await file.arrayBuffer()).byteLength, 24);
  const head = await fetch(base + clip.url, { method:'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('content-length'), '24');
  assert.equal((await head.arrayBuffer()).byteLength, 0);
  const range = await fetch(base + clip.url, { headers:{ range:'bytes=4-7' } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('content-range'), 'bytes 4-7/24');
  assert.equal(await range.text(), 'ftyp');
  const suffix = await fetch(base + clip.url, { headers:{ range:'bytes=-4' } });
  assert.equal(suffix.status, 206);
  assert.equal(suffix.headers.get('content-range'), 'bytes 20-23/24');
  assert.equal((await suffix.arrayBuffer()).byteLength, 4);
  const outside = await fetch(base + clip.url, { headers:{ range:'bytes=100-' } });
  assert.equal(outside.status, 416);
  assert.equal(outside.headers.get('content-range'), 'bytes */24');
  assert.equal((await fetch(base + '/api/story-videos/not-a-file.mp4')).status, 404);
  assert.equal((await fetch(base + '/api/story-videos/' + 'a'.repeat(64) + '.mp4')).status, 404);
  assert.equal((await fetch(base + clip.url, { method:'POST' })).status, 405);

  // --- the saved video ---
  const list = await (await fetch(base + '/api/videos')).json();
  assert.equal(list.videos.length, 1);
  assert.deepEqual(Object.keys(list.videos[0]).sort(),
    ['createdAt', 'generatedAt', 'generatedVideoCount', 'sourceVersionId', 'storyId', 'storyTitle', 'styleId', 'updatedAt']);
  assert.equal(list.videos[0].storyId, storyId);
  assert.equal(list.videos[0].styleId, styleId);
  assert.equal(list.videos[0].sourceVersionId, version.id);
  assert.ok(list.videos[0].storyTitle.length > 0);
  assert.equal(list.videos[0].generatedVideoCount, 1);
  assert.equal(list.videos[0].generatedAt, complete.createdAt);
  const anyStyle = await (await fetch(base + `/api/videos?story=${storyId}`)).json();
  assert.equal(anyStyle.video.styleId, styleId);
  assert.deepEqual(Object.keys(anyStyle.videos), [styleId]);
  const again = await post({ storyId, versionId:version.id, styleId, confirmed:true, transcript });
  assert.equal(again.status, 200);
  const againVideo = (await again.json()).video;
  assert.equal(againVideo.createdAt, complete.createdAt);
  assert.equal(againVideo.clips[0].finishedAt, clip.finishedAt);
  assert.equal((await requests()).length, 2, 'a finished video is returned without a new generation');

  // --- administration ---
  assert.equal((await fetch(base + '/api/admin/ai-models')).status, 401);
  const login = await fetch(base + '/api/admin/login', {
    method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ password:'test-password' }),
  });
  assert.equal(login.status, 200);
  const adminToken = (await login.json()).token;
  const admin = (headers = {}) => ({ authorization:`Bearer ${adminToken}`, ...headers });
  const catalog = await (await fetch(base + '/api/admin/ai-models', { headers:admin() })).json();
  assert.equal(catalog.models.video.length, STATIC_VIDEO_MODELS.length);
  for (const item of catalog.models.video)
    assert.ok(['requested', 'native'].includes(item.sound), item.id + ' declares how its sound is obtained');
  assert.ok(catalog.models.video.some(item => item.provider === 'pollinations' && item.id === DEFAULT_VIDEO_MODEL));
  assert.deepEqual(catalog.videoProviders.map(item => [item.id, item.configured, item.models]), [
    ['pollinations', true, POLLINATIONS_VIDEO_MODELS.length],
    ['minimax', false, MINIMAX_VIDEO_MODELS.length],
    ['edenai', false, EDENAI_VIDEO_MODELS.length],
    ['cloudflare', false, CLOUDFLARE_VIDEO_MODELS.length],
    ['codex-cli', false, 0],
    ['antigravity-cli', false, 0],
  ]);
  const settings = (await (await fetch(base + '/api/admin/ai-settings', { headers:admin() })).json()).settings;
  assert.equal(settings.videoProvider, 'pollinations');
  assert.equal(settings.videoModel, DEFAULT_VIDEO_MODEL);
  assert.equal(settings.videoSeconds, 5);
  const save = body => fetch(base + '/api/admin/ai-settings', {
    method:'POST', headers:admin({ 'content-type':'application/json' }), body:JSON.stringify(body),
  });
  for (const invalid of [{ videoSeconds:0 }, { videoSeconds:61 }, { videoSeconds:5.5 },
    { videoProvider:'codex-cli', videoModel:'gpt-6.1-terra' }, { videoProvider:'puter' },
    { videoModel:'../etc/passwd' }, { videoModel:17 }]) {
    const response = await save({ ...settings, ...invalid });
    assert.equal(response.status, 422, `${JSON.stringify(invalid)} is refused`);
    assert.equal((await response.json()).error, 'invalid_settings');
  }
  const saved = await save({ ...settings, videoSeconds:30 });
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).settings.videoSeconds, 30);
  const longEstimate = await (await fetch(base + '/api/videos/estimate')).json();
  assert.deepEqual([longEstimate.requestedSeconds, longEstimate.clips, longEstimate.clipSeconds, longEstimate.estimatedUsd],
    [30, 2, 15, 2.82]);

  // --- two clips, and the replaced file is removed ---
  const oldFile = clip.url.split('/').pop();
  const regenerated = await post({ storyId, versionId:version.id, styleId, confirmed:true, transcript, action:'regenerate' });
  assert.equal(regenerated.status, 202);
  const second = await waitFor('the regenerated video', video => video.status === 'complete' && video.clips.length === 2);
  assert.equal(second.createdAt, complete.createdAt, 'regeneration keeps the original creation time');
  assert.deepEqual(second.scenes.map(scene => scene.text), ['Scena 1', 'Scena 2']);
  assert.deepEqual(second.clips.map(item => [item.index, item.text, item.seconds, item.status]),
    [[0, 'Scena 1', 15, 'ready'], [1, 'Scena 2', 15, 'ready']]);
  assert.notEqual(second.clips[0].url, second.clips[1].url);
  assert.ok(second.timing.startedAt > complete.timing.finishedAt, 'a new run has its own clock');
  const afterRegenerate = await storedFiles();
  assert.equal(afterRegenerate.length, 2);
  assert.equal(afterRegenerate.includes(oldFile), false, 'the replaced clip file is removed');
  assert.deepEqual(afterRegenerate, second.clips.map(item => item.url.split('/').pop()).sort());
  assert.deepEqual((await requests()).map(item => item.kind), ['text', 'clip', 'text', 'clip', 'clip']);

  // --- cancel while the second clip is generated, then resume ---
  const slowTranscript = transcript + ' slow-clip';
  const cancelling = await post({ storyId, versionId:version.id, styleId, confirmed:true, transcript:slowTranscript, action:'regenerate' });
  assert.equal(cancelling.status, 202);
  const inClips = await waitFor('the second clip', video => video.phase === 'clips' && video.currentClip === 2);
  assert.equal(inClips.status, 'generating');
  assert.equal(inClips.clips[0].status, 'ready');
  assert.equal(inClips.clips[1].status, 'pending');
  assert.ok(inClips.timing.clipsStartedAt > 0);
  assert.ok(inClips.clips[1].startedAt >= inClips.timing.clipsStartedAt);
  await expectError({ storyId, versionId:version.id, styleId, confirmed:true, transcript:slowTranscript, action:'regenerate' },
    409, 'video_generating');
  await expectError({ storyId, versionId:version.id, styleId, action:'delete' }, 409, 'video_generating');
  const joined = await post({ storyId, versionId:version.id, styleId, confirmed:true, transcript:slowTranscript });
  assert.equal(joined.status, 202, 'the running generation is joined, not restarted');
  const cancelled = await post({ storyId, versionId:version.id, styleId, action:'cancel' });
  assert.equal(cancelled.status, 202);
  const stopped = await waitFor('the cancelled video', video => video.status === 'cancelled');
  assert.equal(stopped.error, 'cancelled');
  assert.equal(stopped.phase, 'cancelled');
  assert.equal(stopped.currentClip, null);
  assert.ok(stopped.timing.finishedAt >= stopped.clips[1].startedAt);
  assert.equal(stopped.clips[0].status, 'ready');
  assert.equal(stopped.clips[1].status, 'pending');
  const beforeResume = (await requests()).length;
  const resumed = await post({ storyId, versionId:version.id, styleId, confirmed:true });
  assert.equal(resumed.status, 202, 'a saved script is reused without a transcript');
  const resumedVideo = (await resumed.json()).video;
  assert.equal(resumedVideo.phase, 'clips');
  assert.equal(resumedVideo.timing.scriptStartedAt, null);
  assert.equal(resumedVideo.timing.clipsStartedAt, resumedVideo.timing.startedAt);
  const finished = await waitFor('the resumed video', video => video.status === 'complete');
  assert.equal(finished.clips.length, 2);
  assert.equal(finished.clips[0].finishedAt, stopped.clips[0].finishedAt, 'the clip generated before the cancel is kept');
  assert.ok(finished.clips[1].finishedAt > stopped.timing.finishedAt);
  assert.deepEqual((await requests()).slice(beforeResume).map(item => item.kind), ['clip'], 'only the missing clip is generated');

  // --- a provider without a key, and a model the catalog does not have ---
  assert.equal((await save({ ...settings, videoProvider:'cloudflare', videoModel:'vidu/q3-pro' })).status, 200);
  await expectError({ storyId, versionId:version.id, styleId, confirmed:true, transcript, action:'regenerate' },
    503, 'video_not_configured');
  const cloudflareEstimate = await (await fetch(base + '/api/videos/estimate')).json();
  assert.deepEqual([cloudflareEstimate.provider, cloudflareEstimate.model, cloudflareEstimate.configured],
    ['cloudflare', 'vidu/q3-pro', false]);
  // Cloudflare's MiniMax models are no longer offered, because their request takes no sound switch.
  assert.equal((await save({ ...settings, videoProvider:'cloudflare', videoModel:'minimax/h3' })).status, 200);
  assert.equal((await fetch(base + '/api/videos/estimate')).status, 503,
    'a model that is no longer offered has no estimate');
  assert.equal((await save({ ...settings, videoProvider:'pollinations', videoModel:'nope/nope' })).status, 200,
    'the rule checks the shape of the id; the catalog decides the rest');
  assert.equal((await fetch(base + '/api/videos/estimate')).status, 503);
  await expectError({ storyId, versionId:version.id, styleId, confirmed:true, transcript, action:'regenerate' },
    503, 'video_model_unavailable');
  assert.equal((await save(settings)).status, 200);

  // --- a second style is stored next to the first one ---
  const other = await post({ storyId, versionId:version.id, confirmed:true, transcript });
  assert.equal(other.status, 202);
  assert.equal((await other.json()).video.styleId, DEFAULT_VIDEO_STYLE);
  const otherVideo = await waitFor('the video in the default style',
    video => video.status === 'complete', DEFAULT_VIDEO_STYLE);
  assert.equal(otherVideo.clips.length, 1);
  const both = await (await fetch(base + '/api/videos')).json();
  assert.deepEqual(both.videos.map(item => [item.styleId, item.generatedVideoCount]).sort(),
    [[DEFAULT_VIDEO_STYLE, 2], [styleId, 2]].sort());
  const allStyles = await (await fetch(base + `/api/videos?story=${storyId}`)).json();
  assert.deepEqual(Object.keys(allStyles.videos).sort(), [DEFAULT_VIDEO_STYLE, styleId].sort());

  // --- delete ---
  const deleted = await post({ storyId, versionId:version.id, styleId, action:'delete' });
  assert.equal(deleted.status, 200);
  assert.deepEqual(await deleted.json(), { video:null });
  assert.deepEqual(await storedFiles(), otherVideo.clips.map(item => item.url.split('/').pop()));
  assert.deepEqual(await (await fetch(base + '/api/videos')).json(),
    { videos:[{ ...both.videos.find(item => item.styleId === DEFAULT_VIDEO_STYLE), generatedVideoCount:1 }] });
  assert.deepEqual(await (await fetch(base + `/api/videos?story=${storyId}&style=${styleId}`)).json(), { video:null });
  await expectError({ storyId, versionId:version.id, styleId, action:'delete' }, 404, 'not_found');

  console.log('Story video server: estimate, confirmation, stages, timing, cancel, resume, files and administration passed.');
} finally {
  server.kill();
  await new Promise(resolve => {
    if (server.exitCode !== null) return resolve();
    server.once('exit', resolve);
    setTimeout(resolve, 3000);
  });
  await rm(dir, { recursive:true, force:true }).catch(() => {});
}
