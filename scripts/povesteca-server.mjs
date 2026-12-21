import { createServer } from 'node:http';
import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { pipeline } from 'node:stream';
import { createGzip } from 'node:zlib';
import { execFile } from 'node:child_process';
import { DEFAULT_QUIZ_PROMPT, DEFAULT_QUIZ_RULES_PROMPT, generateQuiz } from './story-quiz.mjs';
import {
  DEFAULT_COMIC_PROMPT, comicContinuityPrompt, generateComic, generateComicImage,
} from './story-comic.mjs';
import { transcribeRecording } from './story-transcription.mjs';
import { getYouTubeTranscript } from './youtube-captions.mjs';
import { DEFAULT_AI_SETTINGS, loadAISettings, saveAISettings, validateAISettings } from './ai-settings.mjs';
import { fetchAIModelCatalog, fetchComfyUIImageModelChoices, fetchComfyUISamplerOptions } from './ai-model-catalog.mjs';
import { comicBillingClass } from './comic-billing.mjs';
import { fetchModelPriceMap, findModelPrice } from './comic-pricing.mjs';
import { addComicUsage } from './comic-usage.mjs';
import { requestTextCompletion } from './ai-text-provider.mjs';
import { loadAdminPassword, verifyAdminPassword } from './admin-auth.mjs';
import { IMAGE_MODELS } from '../src/ai-models.js';
import { textTokenLimit } from '../src/text-token-limits.js';
import { DEFAULT_COMIC_STYLE, getComicStyle, isComicStyle } from '../src/comic-styles.js';
import { DEFAULT_COMIC_TONE, getComicTone, isComicTone } from '../src/comic-tones.js';
import { isComicStoryFreedom } from '../src/comic-story-freedom.js';
import { isComicPages } from '../src/comic-structure.js';
import {
  comicImageFilename, comicImageMime, comicImageUrl, migrateComicImages,
  readComicImage, removeUnreferencedComicImages, storeComicImage,
} from './comic-image-store.mjs';
import { buildVideoPrompt, generateStoryVideoClip, generateVideoScript } from './story-video.mjs';
import { fetchVideoModelCatalog, fetchComfyUIVideoModelChoices, fetchSoundtrackModels } from './ai-model-catalog.mjs';
import { planSoundtracks } from './video-soundtrack-plan.mjs';
import { soundtrackMuxAvailable } from './video-soundtrack-mux.mjs';
import { createStoryVideoJournal } from './story-video-journal.mjs';
import {
  createStoryVideoFileProtection, isStoryVideoFilename, recoverInterruptedStoryVideos,
  removeUnreferencedStoryVideos, storyVideoFilename, storyVideoSize,
  storyVideoUrl, storeStoryVideo,
} from './story-video-store.mjs';
import { DEFAULT_VIDEO_STYLE, getVideoStyle, isVideoStyle } from '../src/video-styles.js';
import {
  COMFYUI_VIDEO_MODELS, findVideoModel, isVideoSeconds, planVideoClips, VIDEO_PROVIDERS,
} from '../src/video-models.js';

const APP_VERSION = JSON.parse(await fs.readFile(new URL('../package.json', import.meta.url), 'utf8')).version;
const HOME = process.env.HOME || '/data/data/com.termux/files/home';
const ROOT = process.env.POVESTECA_ROOT || path.join(HOME, 'povesteca', 'dist');
const CATALOG = process.env.POVESTECA_CATALOG || path.join(HOME, 'povesteca', 'catalog', 'versions.json');
const STORIES = process.env.POVESTECA_STORIES || path.join(path.dirname(CATALOG), 'stories.json');
const DATA_DIR = process.env.POVESTECA_DATA_DIR || path.join(HOME, '.local', 'share', 'povesteca');
const DATA_FILE = path.join(DATA_DIR, 'ratings.json');
const AI_SETTINGS_FILE = path.join(DATA_DIR, 'ai-settings.json');
const CAST_FILE = path.join(DATA_DIR, 'cast-sessions.json');
const SHARED_FILE = path.join(DATA_DIR, 'shared-library.json');
const COMICS_FILE = path.join(DATA_DIR, 'comics.json');
const QUIZZES_FILE = path.join(DATA_DIR, 'quizzes.json');
const TRANSCRIPTS_FILE = path.join(DATA_DIR, 'transcripts.json');
const ADMIN_AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');
const COMIC_IMAGES_DIR = path.join(DATA_DIR, 'comic-images');
const VIDEOS_FILE = path.join(DATA_DIR, 'videos.json');
const VIDEO_JOURNAL_FILE = path.join(DATA_DIR, 'video-cleanup-journal.json');
const STORY_VIDEOS_DIR = path.join(DATA_DIR, 'story-videos');
const HOST = '0.0.0.0';
const PREFIX = process.env.PREFIX || '/data/data/com.termux/files/usr';
const CATT_BIN = path.join(PREFIX, 'bin', 'catt');
const PORT = Number(process.env.POVESTECA_PORT || 8080);
const MIME = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.xml':'application/xml; charset=utf-8', '.txt':'text/plain; charset=utf-8', '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.png':'image/png', '.webp':'image/webp', '.ico':'image/x-icon', '.woff2':'font/woff2', '.mp3':'audio/mpeg', '.mp4':'video/mp4', '.webm':'video/webm' };
let state = { salt: randomBytes(32).toString('hex'), ratings: {}, votes: {}, lastVote: {} };
let castVersions = new Map();
let quizStories = new Map();
let aiSettings = { ...DEFAULT_AI_SETTINGS };
let aiModelCatalog = null;
let aiModelCatalogUntil = 0;
let modelPriceMap, modelPriceMapUntil = 0;
const quizPending = new Map();
const transcriptionPending = new Map();
const comicPending = new Map();
const comicControllers = new Map();
// Every text request of the run so far, for the waiting panel; memory only, bounded.
const comicPrompts = new Map();
const COMIC_PROMPT_LIMIT = 24;
const videoPending = new Map();
const videoControllers = new Map();
const videoReservations = new Set();
const videoFileProtection = createStoryVideoFileProtection();
const videoJournal = createStoryVideoJournal(VIDEO_JOURNAL_FILE);
let videoStorageSafe = false;
const imageTestRates = new Map(), textTestRates = new Map();
const adminSessions = new Map(), adminLoginRates = new Map();
let adminAuth = null;
let castSessions = {};
let castDeviceCache = new Map();
let castDeviceCacheAt = 0;
let castScanPending = null;
let writeQueue = Promise.resolve();
let castWriteQueue = Promise.resolve();
const sharedKeys = ['favStories', 'favVersions', 'favPeople', 'favSources', 'favCols'];
let shared = { favorites: {}, history: [], positions: {}, continueHidden:{}, comicStyleLikes:{} };
let comics = {};
let quizzes = {};
let transcripts = {};
let videos = {};
let videoModelCatalog = null;
let videoModelCatalogUntil = 0;
let sharedWriteQueue = Promise.resolve();

async function loadState() {
  await fs.mkdir(DATA_DIR, { recursive: true });
  aiSettings = await loadAISettings(AI_SETTINGS_FILE);
  adminAuth = await loadAdminPassword(ADMIN_AUTH_FILE);
  try {
    const saved = JSON.parse(await fs.readFile(DATA_FILE, 'utf8'));
    if (saved && saved.ratings && saved.votes && saved.lastVote && saved.salt) state = saved;
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('Ratings data unreadable; starting empty:', e.message);
  }
  const versions = JSON.parse(await fs.readFile(CATALOG, 'utf8'));
  castVersions = new Map(versions.map(v => [v.id, v]));
  try { quizStories = new Map(JSON.parse(await fs.readFile(STORIES, 'utf8')).map(s => [s.id, s])); }
  catch (e) { console.error('Quiz catalogue unavailable:', e.message); }
  try { castSessions = JSON.parse(await fs.readFile(CAST_FILE, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') console.error('Cast sessions unreadable:', e.message); }
  try {
    const savedShared = JSON.parse(await fs.readFile(SHARED_FILE, 'utf8'));
    shared = {
      favorites:{}, history:[], positions:{}, continueHidden:{}, comicStyleLikes:{},
      ...savedShared,
      continueHidden:savedShared.continueHidden || {},
    };
  }
  catch (e) { if (e.code !== 'ENOENT') throw e; }
  try { comics = JSON.parse(await fs.readFile(COMICS_FILE, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') console.error('Comics data unreadable:', e.message); }
  // Upgrade the original one-comic-per-story file in place, retaining each saved comic.
  for (const [storyId, value] of Object.entries(comics)) {
    if (!value || Array.isArray(value)) continue;
    if (value.pages || value.status) {
      value.styleId = isComicStyle(value.styleId) ? value.styleId : DEFAULT_COMIC_STYLE;
      comics[storyId] = { [value.styleId]:value };
    } else {
      for (const [styleId, comic] of Object.entries(value)) {
        if (comic && typeof comic === 'object' && !isComicStyle(comic.styleId))
          comic.styleId = isComicStyle(styleId) ? styleId : DEFAULT_COMIC_STYLE;
      }
    }
  }
  const migratedImages = await migrateComicImages(comics, COMIC_IMAGES_DIR);
  let migratedBilling = false;
  for (const variants of Object.values(comics)) {
    for (const comic of Object.values(variants || {})) {
      if (comic?.imageProvider === 'pollinations' && comic.imageBilling === 'free') {
        comic.imageBilling = null;
        migratedBilling = true;
      }
    }
  }
  if (migratedImages || migratedBilling) await persistComics();
  try { quizzes = JSON.parse(await fs.readFile(QUIZZES_FILE, 'utf8')); }
  catch (e) { if (e.code !== 'ENOENT') console.error('Quiz data unreadable:', e.message); }
  try {
    const saved = JSON.parse(await fs.readFile(TRANSCRIPTS_FILE, 'utf8'));
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      transcripts = Object.fromEntries(Object.entries(saved).filter(([, item]) =>
        item && typeof item.transcript === 'string' && item.transcript.trim().length > 0
        && item.transcript.length <= 100000 && typeof item.source === 'string'));
    }
  } catch (e) { if (e.code !== 'ENOENT') console.error('Transcripts unreadable:', e.message); }
  for (const variants of Object.values(comics))
    for (const comic of Object.values(variants || {}))
      if (comic?.status === 'generating') {
        comic.status = 'failed';
        comic.error = 'interrupted';
        comic.currentImage = null;
        comic.imageProgress = null;
        comic.updatedAt = Date.now();
      }
  let videoSnapshotMissing = false;
  let snapshotValid = true;
  try {
    const savedVideos = JSON.parse(await fs.readFile(VIDEOS_FILE, 'utf8'));
    if (!savedVideos || typeof savedVideos !== 'object' || Array.isArray(savedVideos)
        || Object.values(savedVideos).some(variants => !variants || typeof variants !== 'object' || Array.isArray(variants)))
      throw new Error('Invalid story videos snapshot');
    videos = savedVideos;
  } catch (e) {
    if (e.code === 'ENOENT') videoSnapshotMissing = true;
    else { snapshotValid = false; console.error('Story videos unreadable:', e.message); }
  }
  try {
    const journalEntries = await videoJournal.load();
    if (!snapshotValid || (videoSnapshotMissing && journalEntries.length))
      throw new Error('Story video references unavailable; cleanup disabled');
    const recoveredVideos = recoverInterruptedStoryVideos(videos);
    if (recoveredVideos.changed) {
      // Journal the staged references before publishing the restored snapshot.
      await videoJournal.record(recoveredVideos.stagedFiles);
      await persistVideos();
    }
    await removeUnreferencedStoryVideos([...journalEntries, ...recoveredVideos.stagedFiles],
      videos, STORY_VIDEOS_DIR, videoFileProtection);
    await videoJournal.clear();
    videoStorageSafe = true;
  } catch (error) {
    console.error('Could not persist recovered story videos:', error.message);
  }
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
let comicWriteQueue = Promise.resolve();
function persistComics() {
  const snapshot = JSON.stringify(comics);
  comicWriteQueue = comicWriteQueue.catch(() => {}).then(async () => {
    const tmp = COMICS_FILE + '.tmp';
    await fs.writeFile(tmp, snapshot, { mode:0o600 });
    await fs.rename(tmp, COMICS_FILE);
  });
  return comicWriteQueue;
}
let videoWriteQueue = Promise.resolve();
function persistVideos() {
  const snapshot = JSON.stringify(videos);
  videoWriteQueue = videoWriteQueue.catch(() => {}).then(async () => {
    const tmp = VIDEOS_FILE + '.tmp';
    await fs.writeFile(tmp, snapshot, { mode:0o600 });
    await fs.rename(tmp, VIDEOS_FILE);
  });
  return videoWriteQueue;
}
let quizWriteQueue = Promise.resolve();
function persistQuizzes() {
  const snapshot = JSON.stringify(quizzes);
  quizWriteQueue = quizWriteQueue.catch(() => {}).then(async () => {
    const tmp = QUIZZES_FILE + '.tmp';
    await fs.writeFile(tmp, snapshot, { mode:0o600 });
    await fs.rename(tmp, QUIZZES_FILE);
  });
  return quizWriteQueue;
}
let transcriptWriteQueue = Promise.resolve();
function persistTranscripts() {
  const snapshot = JSON.stringify(transcripts);
  transcriptWriteQueue = transcriptWriteQueue.catch(() => {}).then(async () => {
    const tmp = TRANSCRIPTS_FILE + '.tmp';
    await fs.writeFile(tmp, snapshot, { mode:0o600 });
    await fs.rename(tmp, TRANSCRIPTS_FILE);
  });
  return transcriptWriteQueue;
}
async function saveTranscript(version, transcript, source) {
  if (typeof transcript !== 'string' || transcript.trim().length < 40 || transcript.length > 100000) return;
  if (transcripts[version.id]) return;
  transcripts[version.id] = { transcript:transcript.trim(), source };
  try { await persistTranscripts(); }
  catch (error) {
    delete transcripts[version.id];
    throw error;
  }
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
function adminToken(req) {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '');
  return match?.[1] || '';
}
function adminAuthenticated(req) {
  const token = adminToken(req), now = Date.now();
  for (const [savedToken, expires] of adminSessions) if (expires <= now) adminSessions.delete(savedToken);
  return Boolean(token && adminSessions.has(token));
}
function requireAdmin(req, res) {
  if (aiSettings.adminRequirePassword === false) return true;
  if (!adminAuth) { send(res, 503, { error:'admin_not_configured' }); return false; }
  if (!adminAuthenticated(req)) { send(res, 401, { error:'admin_authentication_required' }); return false; }
  return true;
}
function textModelConfigured(provider) {
  if (['codex-cli', 'antigravity-cli'].includes(provider)) return true;
  if (provider === 'pollinations') return Boolean(process.env.POLLINATIONS_AI);
  if (provider === 'deepseek') return Boolean(process.env.DEEPSEEK_API_KEY);
  if (provider === 'glm') return Boolean(process.env.GLM_API_KEY);
  if (provider === 'opencode-go') return Boolean(process.env.OPENCODE_API_KEY);
  if (provider === 'cloudflare')
    return Boolean(process.env.CLOUDFLARE_API_TOKEN && /^[a-f0-9]{32}$/i.test(process.env.CLOUDFLARE_ACCOUNT_ID || ''));
  if (provider === 'edenai') return Boolean(process.env.EDEN_AI);
  if (provider === 'minimax-coding-plan') return Boolean(process.env.MINIMAX_API_KEY);
  return Boolean(process.env.NVIDIA_API_KEY);
}
function providerForModel(model, provider) {
  if (provider) return provider;
  if (model?.startsWith('edenai:') || model?.startsWith('edenai-universal:')) return 'edenai';
  if (model?.startsWith('pollinations:')) return 'pollinations';
  if (model?.startsWith('minimax:')) return 'minimax';
  if (model?.startsWith('puter:')) return 'puter';
  if (model?.startsWith('comfyui:')) return 'comfyui';
  if (model?.startsWith('@cf/')) return 'cloudflare';
  return 'nvidia';
}
function comicView(comic) {
  if (!comic) return comic;
  const view = {
    ...comic,
    styleId:comic.styleId || DEFAULT_COMIC_STYLE,
    ...(comic.imageProvider === 'pollinations' && comic.imageBilling === 'free' && process.env.POLLINATIONS_AI
      ? { imageBilling:null } : {}),
    ...(Array.isArray(comic.pages) ? {
      pages:comic.pages.map(page => ({
        ...page,
        panels:(page.panels || []).map(panel => ({
          ...panel,
          ...(panel.artwork ? { artwork:comicImageUrl(panel.artwork) } : {}),
        })),
      })),
    } : {}),
  };
  if (!comic.error || comic.diagnostic || comic.error === 'cancelled') return view;
  const imageStage = comic.error.startsWith('image_') || comic.error === 'invalid_image';
  const model = imageStage ? (comic.imageModel || aiSettings.imageModel)
    : (comic.textModel || aiSettings.textModel);
  return {
    ...view,
    diagnostic:{
      stage:imageStage ? 'image_generation' : 'text_generation',
      provider:providerForModel(model, imageStage ? comic.imageProvider : comic.textProvider), model, error:comic.error,
      phase:comic.phase, attempt:comic.attempt, totalAttempts:comic.totalAttempts,
      reason:'Detailed logs were not recorded for this older job.',
    },
  };
}
// First artwork of a saved comic whose file is actually present. A saved comic can
// still list artwork paths whose files are gone; those must not become broken cards.
async function firstComicArtwork(comic) {
  for (const page of comic?.pages || []) {
    for (const panel of page?.panels || []) {
      if (typeof panel?.artwork !== 'string' || !panel.artwork) continue;
      const filename = comicImageFilename(panel.artwork);
      if (filename) {
        try { await fs.access(path.join(COMIC_IMAGES_DIR, filename)); }
        catch { continue; }
      }
      return comicImageUrl(panel.artwork);
    }
  }
  return null;
}
// A style is effectively generated only when its saved comic is complete and every panel still
// has its artwork file on the server. A complete marker alone is not enough: older saved comics
// can point at image files that are missing.
async function isEffectivelyGeneratedComic(comic) {
  if (comic?.status !== 'complete') return false;
  const panels = (comic.pages || []).flatMap(page => page?.panels || []);
  if (!panels.length) return false;
  if (panels.some(panel => typeof panel?.artwork !== 'string' || !panel.artwork)) return false;
  const checks = await Promise.all(panels.map(async panel => {
    const filename = comicImageFilename(panel.artwork);
    if (!filename) return true;
    try { await fs.access(path.join(COMIC_IMAGES_DIR, filename)); return true; }
    catch { return false; }
  }));
  return checks.every(Boolean);
}
// Story date: the latest generation (createdAt) among its effectively generated styles.
// Count: how many of its styles are effectively generated.
async function generatedComicStats(storyId) {
  const times = (await Promise.all(Object.values(comics[storyId] || {}).map(async comic =>
    (await isEffectivelyGeneratedComic(comic)) ? (comic.createdAt || comic.updatedAt || 0) : null)))
    .filter(time => time !== null);
  return { generatedStyleCount:times.length, generatedAt:times.length ? Math.max(...times) : 0 };
}
const comicKey = (storyId, styleId) => `${storyId}:${styleId}`;
function currentSavedQuiz(version) {
  const promptHash = createHash('sha256')
    .update(JSON.stringify([aiSettings.quizPrompt, aiSettings.quizRulesPrompt])).digest('hex');
  return Object.values(quizzes)
    .filter(item => item.versionId === version.id && item.model === aiSettings.textModel
      && (item.provider || 'nvidia') === aiSettings.textProvider
      && (item.promptHash === promptHash
        || (!item.promptHash && aiSettings.quizPrompt === DEFAULT_QUIZ_PROMPT
          && aiSettings.quizRulesPrompt === DEFAULT_QUIZ_RULES_PROMPT)))
    .sort((a, b) => b.updatedAt - a.updatedAt)[0] || null;
}
function quizRewardImagePrompt(story, quiz) {
  const outline = quiz.questions.map((question, index) =>
    `${index + 1}. ${question.question} — ${question.options[question.answer]}`).join('\n');
  return [
    'Create one single child-friendly storybook illustration that summarizes the whole story as one coherent scene, not a comic strip or a collage.',
    `Story: ${story.title}.`,
    `Main events and ideas, taken from the quiz questions and correct answers:\n${outline}`,
    'Bring the main characters, setting, central action, important objects, and resolution together. Use only the story facts above. Make the scene readable and warm, with no text, lettering, numbers, speech bubbles, panels, or watermark.',
  ].join('\n\n');
}
function appendComicLog(comic, event) {
  comic.logs ||= [];
  comic.logs.push({ at:Date.now(), ...event });
  if (comic.logs.length > 80) comic.logs.splice(0, comic.logs.length - 80);
}
// Ends one run and adds its elapsed time to the comic's total.
function closeComicRun(comic, now = Date.now()) {
  const started = Number(comic.startedAt);
  comic.finishedAt = now;
  if (Number.isFinite(started) && started > 0 && now >= started)
    comic.durationMs = (Number(comic.durationMs) || 0) + (now - started);
}
function snapshotComicModel(comic, stage, provider, id, catalog, prices) {
  const model = catalog?.[stage].find(entry => entry.provider === provider && entry.id === id);
  const prefix = { 'codex-cli':'Codex — ', 'antigravity-cli':'Antigravity — ' }[provider];
  const name = model?.name;
  comic[`${stage}Provider`] = provider;
  comic[`${stage}Model`] = id;
  comic[`${stage}ModelName`] = prefix && name?.startsWith(prefix) ? name.slice(prefix.length) : name;
  comic[`${stage}Billing`] = comicBillingClass(provider, model, {
    hasApiKey:provider === 'pollinations' && Boolean(process.env.POLLINATIONS_AI),
  });
  if (stage === 'text') comic.textPrice = findModelPrice(prices, provider, id);
  if (stage === 'image') comic.imageUnitPrice = provider === 'pollinations' && Number.isFinite(model?.pricePerImage)
    ? { amount:model.pricePerImage, currency:'pollen', per:'image' } : null;
}
function comicArtworks(comic) {
  return (comic?.pages || []).flatMap(page => (page.panels || [])
    .map(panel => panel.artwork).filter(Boolean));
}
function appendVideoLog(video, event) {
  video.logs ||= [];
  video.logs.push({ at:Date.now(), ...event });
  if (video.logs.length > 80) video.logs.splice(0, video.logs.length - 80);
}
function videoView(video) {
  if (!video) return video;
  const { previousVideo, ...visible } = video;
  return {
    ...visible,
    // the client shows elapsed times, so it reads the timestamps with the server's clock
    serverTime:Date.now(),
    clips:(video.clips || []).map(clip => {
      const { file, ...rest } = clip;
      const url = storyVideoUrl(file);
      return url ? { ...rest, url } : rest;
    }),
  };
}
function videoProviderConfigured(provider) {
  if (provider === 'comfyui') return true;
  if (provider === 'pollinations') return Boolean(process.env.POLLINATIONS_AI);
  if (provider === 'minimax') return Boolean(process.env.MINIMAX_API_KEY);
  if (provider === 'edenai') return Boolean(process.env.EDEN_AI);
  if (provider === 'cloudflare')
    return Boolean(process.env.CLOUDFLARE_API_TOKEN && /^[a-f0-9]{32}$/i.test(process.env.CLOUDFLARE_ACCOUNT_ID || ''));
  return false;
}
async function getVideoModelCatalog({ includeLocal = false } = {}) {
  if (!videoModelCatalog || videoModelCatalogUntil <= Date.now()) {
    videoModelCatalog = await fetchVideoModelCatalog({ includeLocal:false, includeSoundtrack:false });
    videoModelCatalogUntil = Date.now() + 60 * 60 * 1000;
  }
  if (!includeLocal) return videoModelCatalog;
  if (includeLocal === 'choices') {
    const soundtrack = await fetchSoundtrackModels();
    return {
      video:[...videoModelCatalog.video, ...COMFYUI_VIDEO_MODELS.map(model => ({
        ...model, ...(model.available === false ? {} : { availabilityUnchecked:true }),
      }))],
      soundtrack,
    };
  }
  // Local availability and the live audio catalog are not cached with the cloud model list.
  const [local, soundtrack] = await Promise.all([fetchComfyUIVideoModelChoices(), fetchSoundtrackModels()]);
  return { video:[...videoModelCatalog.video, ...local], soundtrack };
}
// A saved video counts as generated only when it is complete and every clip file is still on disk.
async function isEffectivelyGeneratedVideo(video) {
  if (video?.status !== 'complete') return false;
  const clips = video.clips || [];
  if (!clips.length) return false;
  const checks = await Promise.all(clips.map(async clip => {
    const filename = storyVideoFilename(clip?.file);
    if (!filename) return false;
    try { await fs.access(path.join(STORY_VIDEOS_DIR, filename)); return true; }
    catch { return false; }
  }));
  return checks.every(Boolean);
}
async function generatedVideoStats(storyId) {
  const times = (await Promise.all(Object.values(videos[storyId] || {}).map(async video =>
    (await isEffectivelyGeneratedVideo(video)) ? (video.createdAt || video.updatedAt || 0) : null)))
    .filter(time => time !== null);
  return { generatedVideoCount:times.length, generatedAt:times.length ? Math.max(...times) : 0 };
}
const videoKey = (storyId, styleId) => `${storyId}:${styleId}`;
function send(res, status, data, extra = {}) {
  res.writeHead(status, { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', 'x-content-type-options':'nosniff', ...extra });
  res.end(JSON.stringify(data));
}
async function requestBody(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 200000) throw new Error('large');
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
async function getModelPriceMap() {
  if (modelPriceMapUntil <= Date.now()) {
    modelPriceMap = fetchModelPriceMap().catch(() => ({}));
    modelPriceMapUntil = Date.now() + 60 * 60 * 1000;
  }
  return modelPriceMap;
}
async function getCachedAIModelCatalog() {
  if (!aiModelCatalog || aiModelCatalogUntil <= Date.now()) {
    aiModelCatalog = await fetchAIModelCatalog({
      includeComfyUI:false,
      accountId:process.env.CLOUDFLARE_ACCOUNT_ID,
      cloudflareToken:process.env.CLOUDFLARE_API_TOKEN,
      minimaxApiKey:process.env.MINIMAX_API_KEY,
      edenApiKey:process.env.EDEN_AI,
      pollinationsApiKey:process.env.POLLINATIONS_AI,
      deepseekApiKey:process.env.DEEPSEEK_API_KEY,
      opencodeApiKey:process.env.OPENCODE_API_KEY,
    });
    aiModelCatalogUntil = Date.now() + 60 * 60 * 1000;
  }
  return aiModelCatalog;
}
async function getAIModelCatalog({ includeComfyUI = false } = {}) {
  if (!includeComfyUI) return getCachedAIModelCatalog();
  const [catalog, localModels] = await Promise.all([
    getCachedAIModelCatalog(), fetchComfyUIImageModelChoices(),
  ]);
  return { ...catalog, image:[...catalog.image, ...localModels] };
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
  let playerState = String(info.player_state || '').toUpperCase();
  if (playerState === 'IDLE' && String(info.idle_reason || '').toUpperCase() === 'FINISHED') playerState = 'FINISHED';
  if (!['PLAYING', 'PAUSED', 'BUFFERING', 'FINISHED'].includes(playerState)) return null;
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
  if (url.pathname === '/api/health' && req.method === 'GET') return send(res, 200, { ok:true, version:APP_VERSION });
  if (url.pathname.startsWith('/api/comic-images/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD')
      return send(res, 405, { error:'method' }, { allow:'GET, HEAD' });
    const filename = url.pathname.slice('/api/comic-images/'.length);
    const image = await readComicImage(filename, COMIC_IMAGES_DIR);
    const mime = comicImageMime(filename);
    if (!image || !mime) return send(res, 404, { error:'not_found' });
    res.writeHead(200, {
      'content-type':mime,
      'content-length':image.length,
      'cache-control':'private, max-age=31536000, immutable',
      'x-content-type-options':'nosniff',
    });
    return res.end(req.method === 'HEAD' ? undefined : image);
  }
  if (url.pathname.startsWith('/api/story-videos/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD')
      return send(res, 405, { error:'method' }, { allow:'GET, HEAD' });
    const filename = url.pathname.slice('/api/story-videos/'.length);
    const size = await storyVideoSize(filename, STORY_VIDEOS_DIR);
    if (size === null) return send(res, 404, { error:'not_found' });
    // Browsers ask for byte ranges to seek inside a video, so every answer advertises them.
    const headers = {
      'content-type':'video/mp4', 'accept-ranges':'bytes',
      'cache-control':'private, max-age=31536000, immutable', 'x-content-type-options':'nosniff',
    };
    let start = 0, end = Math.max(0, size - 1), status = 200;
    const range = size > 0 ? /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '') : null;
    if (range && (range[1] || range[2])) {
      if (range[1] === '') {
        const length = Number(range[2]);
        start = Number.isFinite(length) ? Math.max(0, size - length) : size;
      } else {
        start = Number(range[1]);
        end = range[2] === '' ? size - 1 : Math.min(Number(range[2]), size - 1);
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) {
        res.writeHead(416, { ...headers, 'content-range':`bytes */${size}` });
        return res.end();
      }
      status = 206;
      headers['content-range'] = `bytes ${start}-${end}/${size}`;
    }
    headers['content-length'] = String(end - start + 1);
    res.writeHead(status, headers);
    if (req.method === 'HEAD') return res.end();
    return pipeline(createReadStream(path.join(STORY_VIDEOS_DIR, filename), { start, end }), res,
      e => { if (e) console.error('Story video response error:', e.message); });
  }
  if (url.pathname === '/api/admin/session' && req.method === 'GET')
    return send(res, 200, {
      configured:Boolean(adminAuth),
      authenticated:adminAuthenticated(req) || aiSettings.adminRequirePassword === false,
      passwordRequired:aiSettings.adminRequirePassword !== false,
    });
  if (url.pathname === '/api/admin/login') {
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'POST' });
    const origin = req.headers.origin;
    if ((origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`)
        || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return send(res, 403, { error:'origin' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    if (!adminAuth) return send(res, 503, { error:'admin_not_configured' });
    if (typeof body.password !== 'string' || !body.password.length || body.password.length > 256)
      return send(res, 400, { error:'bad' });
    const who = ipKey(req), now = Date.now();
    const failures = (adminLoginRates.get(who) || []).filter(t => t > now - 15 * 60 * 1000);
    if (failures.length >= 5) return send(res, 429, { error:'admin_rate_limit' });
    if (!await verifyAdminPassword(adminAuth, body.password)) {
      adminLoginRates.set(who, [...failures, now]);
      return send(res, 401, { error:'invalid_credentials' });
    }
    adminLoginRates.delete(who);
    const token = randomBytes(32).toString('hex');
    const expiresAt = now + 8 * 60 * 60 * 1000;
    adminSessions.set(token, expiresAt);
    if (adminSessions.size > 100) adminSessions.delete(adminSessions.keys().next().value);
    return send(res, 200, { token, expiresAt });
  }
  if (url.pathname === '/api/admin/logout') {
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'POST' });
    adminSessions.delete(adminToken(req));
    return send(res, 200, { ok:true });
  }
  if (url.pathname.startsWith('/api/admin/') && !requireAdmin(req, res)) return;
  if (url.pathname === '/api/admin/ai-settings') {
    if (req.method === 'GET') return send(res, 200, { settings:aiSettings });
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'GET, POST' });
    const origin = req.headers.origin;
    if ((origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`)
        || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return send(res, 403, { error:'origin' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    const settings = validateAISettings(body);
    if (!settings) return send(res, 422, { error:'invalid_settings' });
    try {
      aiSettings = await saveAISettings(AI_SETTINGS_FILE, settings);
      return send(res, 200, { settings:aiSettings });
    } catch (error) {
      console.error('AI settings could not be saved:', error.message);
      return send(res, 500, { error:'settings_unavailable' });
    }
  }
  if (url.pathname === '/api/app-settings' && req.method === 'GET') {
    return send(res, 200, {
      showActivitiesEarly:aiSettings.showActivitiesEarly,
      comicPages:aiSettings.comicPages,
      comicPanelsPerPage:aiSettings.comicPanelsPerPage,
      comicMaxPages:aiSettings.comicMaxPages,
      comicStyleOrder:aiSettings.comicStyleOrder,
      comicEnabledStyles:aiSettings.comicEnabledStyles,
      comicToneOrder:aiSettings.comicToneOrder,
      defaultComicTone:aiSettings.defaultComicTone,
      comicStoryFreedom:aiSettings.comicStoryFreedom,
      comicEnabledStoryFreedoms:aiSettings.comicEnabledStoryFreedoms,
      comicToneRewriteEnabled:aiSettings.comicToneRewriteEnabled,
    });
  }
  if (url.pathname === '/api/admin/ai-models' && req.method === 'GET') {
    const [models, videoModels, { samplers, schedulers }] = await Promise.all([
      getAIModelCatalog({ includeComfyUI:true }), getVideoModelCatalog({ includeLocal:'choices' }), fetchComfyUISamplerOptions(),
    ]);
    return send(res, 200, {
      models:{ ...models, video:videoModels.video, soundtrack:videoModels.soundtrack },
      comfyuiSamplers:[...new Set([...samplers, 'euler', 'lcm', 'dpmpp_sde', 'dpmpp_2m', 'uni_pc', 'ddim'])],
      comfyuiSchedulers:[...new Set([...schedulers, 'simple', 'sgm_uniform', 'karras', 'exponential',
        'beta', 'normal', 'ddim_uniform', 'linear_quadratic', 'kl_optimal'])],
      videoProviders:VIDEO_PROVIDERS.map(provider => ({
        id:provider.id, name:provider.name, configured:videoProviderConfigured(provider.id),
        models:videoModels.video.filter(model => model.provider === provider.id).length,
      })),
    });
  }
  if (url.pathname === '/api/admin/test-text') {
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'POST' });
    const origin = req.headers.origin;
    if ((origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`)
        || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return send(res, 403, { error:'origin' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    if (typeof body?.provider !== 'string' || typeof body?.model !== 'string'
        || !Array.isArray(body.messages) || !body.messages.length || body.messages.length > 12
        || !body.messages.every(message => message && ['user','assistant'].includes(message.role)
          && typeof message.content === 'string' && message.content.trim().length > 0
          && message.content.length <= 2000)
        || body.messages.at(-1)?.role !== 'user')
      return send(res, 422, { error:'invalid_text_test' });
    const catalog = await getAIModelCatalog();
    if (!catalog.text.some(item => item.provider === body.provider && item.id === body.model))
      return send(res, 422, { error:'invalid_text_model' });
    if (!textModelConfigured(body.provider)) return send(res, 503, { error:'text_not_configured' });
    const who = ipKey(req), now = Date.now();
    const recent = (textTestRates.get(who) || []).filter(t => t > now - 60 * 60 * 1000);
    if (recent.length >= 30) return send(res, 429, { error:'text_rate_limit' });
    recent.push(now);
    textTestRates.set(who, recent);
    try {
      const providerRequest = await requestTextCompletion({
        provider:body.provider, model:body.model,
        apiKey:process.env.NVIDIA_API_KEY, edenApiKey:process.env.EDEN_AI,
        minimaxApiKey:process.env.MINIMAX_API_KEY, pollinationsApiKey:process.env.POLLINATIONS_AI,
        deepseekApiKey:process.env.DEEPSEEK_API_KEY,
        glmApiKey:process.env.GLM_API_KEY,
        opencodeApiKey:process.env.OPENCODE_API_KEY,
        cloudflareAccountId:process.env.CLOUDFLARE_ACCOUNT_ID,
        cloudflareApiToken:process.env.CLOUDFLARE_API_TOKEN,
        timeoutSeconds:aiSettings.textTimeoutSeconds,
        maxOutputTokens:textTokenLimit(aiSettings.textTokenLimits, body.provider, body.model),
        body:{
          stream:false, max_tokens:body.provider === 'deepseek' ? 8000 : 2000,
          messages:[{ role:'system', content:'You are a helpful assistant. Reply to the user in the language they use.' },
            ...body.messages],
        },
      });
      if (providerRequest.error) return send(res, 503, { error:providerRequest.error });
      const response = providerRequest.response;
      if (!response.ok) return send(res, 502, {
        error:'text_provider_unavailable', providerStatus:response.status,
      });
      const data = await response.json();
      const answer = data?.choices?.[0]?.message?.content;
      if (typeof answer !== 'string' || !answer.trim())
        return send(res, 502, { error:'invalid_text_response' });
      return send(res, 200, { answer:answer.slice(0, 12000) });
    } catch (error) {
      console.error('Text model test failed:', error.name);
      return send(res, 502, {
        error:error.name === 'TimeoutError' || error.name === 'AbortError' ? 'request_timeout' : 'text_provider_unavailable',
      });
    }
  }
  if (url.pathname === '/api/admin/test-image') {
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'POST' });
    const origin = req.headers.origin;
    if ((origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`)
        || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return send(res, 403, { error:'origin' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    if (typeof body?.model !== 'string' || typeof body?.prompt !== 'string'
        || body.prompt.trim().length < 3 || body.prompt.length > 2000)
      return send(res, 422, { error:'invalid_prompt' });
    const provider = typeof body.provider === 'string' ? body.provider
      : IMAGE_MODELS.find(item => item.id === body.model)?.provider;
    const imageModels = provider === 'comfyui' ? await fetchComfyUIImageModelChoices()
      : (await getAIModelCatalog()).image;
    const listedModel = imageModels.some(item => item.id === body.model && item.provider === provider);
    if (!listedModel) return send(res, 422, { error:'invalid_image_model' });
    const who = ipKey(req), now = Date.now();
    const recent = (imageTestRates.get(who) || []).filter(t => t > now - 60 * 60 * 1000);
    if (recent.length >= 10) return send(res, 429, { error:'image_rate_limit' });
    recent.push(now);
    imageTestRates.set(who, recent);
    const result = await generateComicImage({
      story:{ title:'Image model test' }, panel:{ scene:body.prompt.trim() }, prompt:body.prompt.trim(),
      model:body.model, provider, accountId:process.env.CLOUDFLARE_ACCOUNT_ID,
      ...(provider === 'comfyui' ? {
        resolution:aiSettings.comicImageResolution,
        sampler:aiSettings.comfyuiSampler, scheduler:aiSettings.comfyuiScheduler,
        steps:aiSettings.comfyuiSteps, cfg:aiSettings.comfyuiCfg,
        timeoutSeconds:aiSettings.comfyuiTimeoutSeconds,
        refine:aiSettings.comfyuiRefinePass,
      } : {}),
      apiToken:process.env.CLOUDFLARE_API_TOKEN, edenApiKey:process.env.EDEN_AI,
      pollinationsApiKey:process.env.POLLINATIONS_AI, minimaxApiKey:process.env.MINIMAX_API_KEY,
      puterAuthToken:process.env.PUTER_AUTH_TOKEN || process.env.PUTER_JS,
    });
    if (!result.artwork) {
      const status = result.error === 'image_not_configured' ? 503
        : result.error === 'image_rate_limit' ? 429 : 502;
      return send(res, status, {
        error:result.error || 'image_provider_unavailable',
        ...(result.httpStatus ? { providerStatus:result.httpStatus } : {}),
      });
    }
    const artwork = Buffer.isBuffer(result.artwork)
      ? `data:image/png;base64,${result.artwork.toString('base64')}` : result.artwork;
    return send(res, 200, { artwork });
  }
  if (url.pathname === '/api/transcribe') {
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'POST' });
    const origin = req.headers.origin;
    if ((origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`)
        || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return send(res, 403, { error:'origin' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    if (!body || typeof body.versionId !== 'string') return send(res, 400, { error:'bad' });
    const version = castVersions.get(body.versionId);
    if (!version) return send(res, 404, { error:'not_found' });
    const usesYouTubeCaptions = version.links.some(link => link.type === 'youtube')
      && !version.links.some(link => link.type === 'audio' || link.type === 'archive');
    const savedTranscript = transcripts[version.id];
    if (savedTranscript) return send(res, 200, savedTranscript);
    let pending = transcriptionPending.get(version.id);
    if (!pending) {
      pending = !usesYouTubeCaptions
        ? transcribeRecording({
          version, provider:aiSettings.transcriptionProvider, model:aiSettings.transcriptionModel,
          accountId:process.env.CLOUDFLARE_ACCOUNT_ID, apiToken:process.env.CLOUDFLARE_API_TOKEN,
          edenApiKey:process.env.EDEN_AI,
          pollinationsApiKey:process.env.POLLINATIONS_AI, minimaxApiKey:process.env.MINIMAX_API_KEY,
          puterAuthToken:process.env.PUTER_AUTH_TOKEN || process.env.PUTER_JS,
        })
        : getYouTubeTranscript({ version });
      transcriptionPending.set(version.id, pending);
      pending.finally(() => transcriptionPending.delete(version.id)).catch(() => {});
    }
    try {
      const result = await pending;
      if (!result.transcript) return send(res, result.error === 'transcription_source_unavailable' ? 422
        : result.error === 'transcription_not_configured' ? 503
          : result.error === 'transcription_rate_limit' ? 429
            : result.error === 'transcription_audio_too_large' || result.error === 'transcription_audio_too_long' ? 413
              : 502, result);
      const transcriptionSource = aiSettings.transcriptionProvider === 'edenai'
        ? aiSettings.transcriptionModel.replace(/^edenai:/, '') : aiSettings.transcriptionModel;
      const response = { ...result, source:usesYouTubeCaptions ? 'youtube-captions'
        : `${aiSettings.transcriptionProvider}:${transcriptionSource}` };
      try { await saveTranscript(version, response.transcript, response.source); }
      catch (error) {
        console.error('Could not save transcript:', error.message);
        return send(res, 500, { error:'transcript_storage_unavailable' });
      }
      return send(res, 200, response);
    } catch (error) {
      console.error('Transcription request failed:', error.name);
      return send(res, 502, { error:'transcription_provider_unavailable' });
    }
  }
  if (url.pathname === '/api/quiz') {
    if (req.method === 'GET') {
      const versionId = url.searchParams.get('versionId');
      const version = typeof versionId === 'string' ? castVersions.get(versionId) : null;
      if (!version) return send(res, 404, { error:'not_found' });
      const saved = currentSavedQuiz(version);
      return send(res, 200, {
        quiz:Array.isArray(saved?.quiz?.questions) && saved.quiz.questions.length === 10
          ? saved.quiz : null,
      });
    }
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'GET, POST' });
    const origin = req.headers.origin;
    if ((origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`)
        || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return send(res, 403, { error:'origin' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    if (!body || typeof body.versionId !== 'string') return send(res, 400, { error:'bad' });
    const version = castVersions.get(body.versionId);
    const story = version && quizStories.get(version.storyId);
    if (!version || !story) return send(res, 404, { error:'not_found' });
    if (typeof body.transcript !== 'string' || body.transcript.length < 40 || body.transcript.length > 100000)
      return send(res, 422, { error:'transcription_required' });
    try {
      await saveTranscript(version, body.transcript, version.links.some(link => link.type === 'youtube')
        && !version.links.some(link => link.type === 'audio' || link.type === 'archive')
        ? 'youtube-captions' : 'cloudflare-whisper');
    } catch (error) {
      console.error('Could not save transcript:', error.message);
      return send(res, 500, { error:'transcript_storage_unavailable' });
    }
    const promptHash = createHash('sha256')
      .update(JSON.stringify([aiSettings.quizPrompt, aiSettings.quizRulesPrompt])).digest('hex');
    const textCacheId = aiSettings.textProvider === 'nvidia' ? aiSettings.textModel
      : aiSettings.textProvider + '@' + aiSettings.textModel;
    const cacheKey = version.id + ':' + textCacheId + ':' + promptHash + ':'
      + createHash('sha256').update(body.transcript).digest('hex');
    if (quizzes[cacheKey]?.quiz?.questions?.length === 10)
      return send(res, 200, { quiz:quizzes[cacheKey].quiz });
    const legacyCacheKey = version.id + ':' + aiSettings.textModel + ':'
      + createHash('sha256').update(body.transcript).digest('hex');
    if (aiSettings.quizPrompt === DEFAULT_QUIZ_PROMPT
        && aiSettings.quizRulesPrompt === DEFAULT_QUIZ_RULES_PROMPT
        && quizzes[legacyCacheKey]?.quiz?.questions?.length === 10)
      return send(res, 200, { quiz:quizzes[legacyCacheKey].quiz });
    if (!textModelConfigured(aiSettings.textProvider)) return send(res, 503, { error:'not_configured' });
    try {
      let pending = quizPending.get(cacheKey);
      if (!pending) {
        pending = generateQuiz({
          story, version, transcript:body.transcript, provider:aiSettings.textProvider,
          apiKey:process.env.NVIDIA_API_KEY, edenApiKey:process.env.EDEN_AI,
          minimaxApiKey:process.env.MINIMAX_API_KEY, pollinationsApiKey:process.env.POLLINATIONS_AI,
          deepseekApiKey:process.env.DEEPSEEK_API_KEY,
          glmApiKey:process.env.GLM_API_KEY,
          opencodeApiKey:process.env.OPENCODE_API_KEY,
          cloudflareAccountId:process.env.CLOUDFLARE_ACCOUNT_ID,
          cloudflareApiToken:process.env.CLOUDFLARE_API_TOKEN, model:aiSettings.textModel,
          timeoutSeconds:aiSettings.textTimeoutSeconds, systemPrompt:aiSettings.quizPrompt,
          maxOutputTokens:textTokenLimit(aiSettings.textTokenLimits, aiSettings.textProvider, aiSettings.textModel),
          rulesPrompt:aiSettings.quizRulesPrompt,
        });
        quizPending.set(cacheKey, pending);
        pending.finally(() => quizPending.delete(cacheKey)).catch(() => {});
      }
      const result = await pending;
      if (!result.quiz) return send(res, result.error === 'insufficient_context' ? 422 : 502, result);
      for (const [key, item] of Object.entries(quizzes)) {
        if (item.versionId === version.id && item.model === aiSettings.textModel
            && (item.provider || 'nvidia') === aiSettings.textProvider) delete quizzes[key];
      }
      quizzes[cacheKey] = {
        versionId:version.id, provider:aiSettings.textProvider, model:aiSettings.textModel, promptHash,
        quiz:result.quiz, updatedAt:Date.now(),
      };
      await persistQuizzes();
      return send(res, 200, { quiz:result.quiz });
    } catch (e) {
      console.error('Quiz generation failed:', e.name);
      return send(res, 502, { error:'provider_unavailable' });
    }
  }
  if (url.pathname === '/api/quiz-reward-image') {
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'POST' });
    const origin = req.headers.origin;
    if ((origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`)
        || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return send(res, 403, { error:'origin' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    if (!body || typeof body.versionId !== 'string') return send(res, 400, { error:'bad' });
    const version = castVersions.get(body.versionId);
    const story = version && quizStories.get(version.storyId);
    if (!version || !story) return send(res, 404, { error:'not_found' });
    const saved = currentSavedQuiz(version);
    const questions = saved?.quiz?.questions;
    if (!Array.isArray(questions) || questions.length !== 10)
      return send(res, 409, { error:'quiz_not_ready' });
    if (!Array.isArray(body.answers) || body.answers.length !== 10
        || !questions.every((question, index) => body.answers[index] === question.answer))
      return send(res, 422, { error:'quiz_not_perfect' });
    const style = getComicStyle(DEFAULT_COMIC_STYLE);
    const toneId = aiSettings.defaultComicTone || DEFAULT_COMIC_TONE;
    const tone = getComicTone(toneId);
    const outline = quizRewardImagePrompt(story, saved.quiz);
    const result = await generateComicImage({
      story,
      panel:{ scene:outline, visual:outline, search:outline },
      promptTemplate:aiSettings.imagePrompt,
      provider:aiSettings.imageProvider,
      accountId:process.env.CLOUDFLARE_ACCOUNT_ID,
      apiToken:process.env.CLOUDFLARE_API_TOKEN,
      edenApiKey:process.env.EDEN_AI,
      pollinationsApiKey:process.env.POLLINATIONS_AI,
      minimaxApiKey:process.env.MINIMAX_API_KEY,
      puterAuthToken:process.env.PUTER_AUTH_TOKEN || process.env.PUTER_JS,
      model:aiSettings.imageModel,
      resolution:aiSettings.comicImageResolution,
      sampler:aiSettings.comfyuiSampler, scheduler:aiSettings.comfyuiScheduler,
      steps:aiSettings.comfyuiSteps, cfg:aiSettings.comfyuiCfg,
      timeoutSeconds:aiSettings.comfyuiTimeoutSeconds,
      refine:aiSettings.comfyuiRefinePass,
      continuityEnabled:false,
      style:{
        ...style,
        imagePrompt:aiSettings.comicStylePrompts[DEFAULT_COMIC_STYLE]?.image || style.imagePrompt,
      },
      tone:{
        ...tone,
        imagePrompt:aiSettings.comicTonePrompts[toneId]?.image || tone.imagePrompt,
      },
    });
    if (!result.artwork) {
      const status = result.error === 'image_not_configured' ? 503
        : result.error === 'image_rate_limit' ? 429 : 502;
      return send(res, status, result);
    }
    return send(res, 200, { artwork:result.artwork });
  }
  if (url.pathname === '/api/comics/prompt' && req.method === 'GET') {
    const storyId = url.searchParams.get('story');
    const styleId = url.searchParams.get('style');
    if (!storyId || !styleId || !isComicStyle(styleId)) return send(res, 400, { error:'bad' });
    const saved = comicPrompts.get(comicKey(storyId, styleId)) || [];
    return send(res, 200, { requests:saved });
  }
  if (url.pathname === '/api/comics') {
    if (req.method === 'GET') {
      const storyId = url.searchParams.get('story');
      const styleId = url.searchParams.get('style');
      if (storyId) {
        if (styleId && isComicStyle(styleId)) {
          const comic = comicView(comics[storyId]?.[styleId] || null);
          return send(res, 200, { comic });
        }
        const variants = Object.fromEntries(Object.entries(comics[storyId] || {})
          .map(([style, item]) => [style, comicView(item)]));
        return send(res, 200, {
          comic:Object.values(variants).find(item => item.status === 'complete')
            || Object.values(variants)[0] || null,
          comics:variants,
        });
      }
      const stats = new Map(await Promise.all(Object.keys(comics).map(async storyId =>
        [storyId, await generatedComicStats(storyId)])));
      return send(res, 200, { comics:await Promise.all(Object.values(comics).flatMap(variants =>
        Object.values(variants || {}).filter(item => item.status === 'complete').map(async item => {
          const thumbnail = await firstComicArtwork(item);
          const stat = stats.get(item.storyId) || { generatedStyleCount:0, generatedAt:0 };
          return {
            storyId:item.storyId, storyTitle:item.storyTitle, sourceVersionId:item.sourceVersionId,
            styleId:item.styleId || DEFAULT_COMIC_STYLE,
            updatedAt:item.updatedAt,
            createdAt:item.createdAt,
            generatedAt:stat.generatedAt,
            generatedStyleCount:stat.generatedStyleCount,
            ...(thumbnail ? { thumbnail } : {}),
          };
        }))) });
    }
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'GET, POST' });
    const origin = req.headers.origin;
    if ((origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`)
        || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return send(res, 403, { error:'origin' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    if (typeof body.storyId !== 'string') return send(res, 400, { error:'bad' });
    const story = quizStories.get(body.storyId);
    if (!story) return send(res, 404, { error:'not_found' });
    const version = typeof body.versionId === 'string' ? castVersions.get(body.versionId) : null;
    if (!version || version.storyId !== story.id) return send(res, 404, { error:'not_found' });
    if (body.styleId !== undefined && !isComicStyle(body.styleId)) return send(res, 400, { error:'bad_style' });
    if (body.toneId !== undefined && !isComicTone(body.toneId)) return send(res, 400, { error:'bad_tone' });
    const targetStyleId = body.styleId || DEFAULT_COMIC_STYLE;
    const targetToneId = body.toneId || DEFAULT_COMIC_TONE;
    if (body.action === 'cancel') {
      const key = comicKey(body.storyId, targetStyleId);
      const controller = comicControllers.get(key);
      const comic = comics[body.storyId]?.[targetStyleId];
      if (!controller || !comic || comic.status !== 'generating')
        return send(res, 409, { error:'comic_not_generating' });
      controller.abort();
      return send(res, 202, { comic:comicView(comic) });
    }
    if (body.action === 'delete-images') {
      const comic = comics[body.storyId]?.[targetStyleId];
      if (!comic) return send(res, 404, { error:'not_found' });
      if (comic.status === 'generating') return send(res, 409, { error:'comic_generating' });
      const removedArtworks = [];
      for (const page of comic.pages || []) {
        for (const panel of page.panels || []) {
          if (panel.artwork) removedArtworks.push(panel.artwork);
          delete panel.artwork;
        }
      }
      comic.updatedAt = Date.now();
      try { await persistComics(); }
      catch (error) {
        console.error('Could not delete comic images:', error.message);
        return send(res, 500, { error:'comic_storage_unavailable' });
      }
      await removeUnreferencedComicImages(removedArtworks, comics, COMIC_IMAGES_DIR);
      return send(res, 200, { comic:comicView(comic) });
    }
    if (body.action && !['regenerate', 'retone', 'reimages', 'resume-images'].includes(body.action)) return send(res, 400, { error:'bad' });
    const storyFreedom = body.storyFreedom === undefined ? aiSettings.comicStoryFreedom : body.storyFreedom;
    if (!isComicStoryFreedom(storyFreedom) || !aiSettings.comicEnabledStoryFreedoms.includes(storyFreedom))
      return send(res, 400, { error:'bad_story_freedom' });
    // The page count comes from the generation page and stays inside the maximum set in Administration.
    const requestedPages = body.pages === undefined ? aiSettings.comicPages : body.pages;
    if (!isComicPages(requestedPages, aiSettings.comicMaxPages))
      return send(res, 400, { error:'bad_pages' });
    // Keep retone as an alias for older clients, but always regenerate all artwork.
    const regenerate = body.action === 'regenerate' || body.action === 'retone';
    const reimages = body.action === 'reimages';
    const resumeImages = body.action === 'resume-images';
    const replaceImages = regenerate || reimages;
    const jobSettings = { ...aiSettings, comicStoryFreedom:storyFreedom };
    if (!reimages && !resumeImages && jobSettings.comicStoryFreedom !== 'unrelated' && typeof body.transcript === 'string') {
      try {
        await saveTranscript(version, body.transcript, version.links.some(link => link.type === 'youtube')
          && !version.links.some(link => link.type === 'audio' || link.type === 'archive')
          ? 'youtube-captions' : 'cloudflare-whisper');
      } catch (error) {
        console.error('Could not save transcript:', error.message);
        return send(res, 500, { error:'transcript_storage_unavailable' });
      }
    }
    const existing = comics[body.storyId]?.[targetStyleId];
    if (existing?.status === 'complete' && !replaceImages && !resumeImages) return send(res, 200, { comic:comicView(existing) });
    if ((replaceImages || resumeImages) && existing?.status === 'generating') return send(res, 409, { error:'comic_generating' });
    if ((reimages || resumeImages) && !existing?.pages?.some(page => page.panels?.length))
      return send(res, 409, { error:'no_text_to_reuse' });
    if (!reimages && !resumeImages && jobSettings.comicStoryFreedom !== 'unrelated' && (regenerate || !existing?.pages?.length)
        && (typeof body.transcript !== 'string'
        || body.transcript.length < 40 || body.transcript.length > 100000))
      return send(res, 422, { error:'transcription_required' });
    const pendingKey = comicKey(body.storyId, targetStyleId);
    if (comicPending.has(pendingKey)) {
      return send(res, 202, { comic:comicView(existing) });
    }
    const hadCompleteComic = existing?.status === 'complete';
    const previousComplete = hadCompleteComic ? { ...existing } : null;
    const beforeReimages = reimages ? { ...existing } : null;
    const replacedArtworks = replaceImages ? comicArtworks(existing) : [];
    const controller = new AbortController();
    const pending = (async () => {
      let comic = comics[body.storyId]?.[targetStyleId] || {
        storyId:body.storyId, storyTitle:story.title, sourceVersionId:version.id,
        styleId:targetStyleId, status:'generating', pages:[], createdAt:Date.now(), updatedAt:Date.now(),
      };
      comic.sourceVersionId ||= version.id;
      comic.styleId = targetStyleId;
      const needsText = !reimages && !resumeImages && (regenerate || !comic.pages.length);
      const needsImages = reimages || resumeImages || needsText || comic.pages.some(page => page.panels.some(panel => !panel.artwork));
      if (reimages) {
        comic.pages = comic.pages.map(page => ({
          ...page, panels:page.panels.map(({ artwork, ...panel }) => panel),
        }));
      }
      if (reimages || resumeImages) {
        comic.phase = 'illustrating';
        comic.currentImage = null;
      }
      const hasSavedImages = !needsText && comicArtworks(comic).length > 0;
      if (needsImages) comic.imageResolution = jobSettings.comicImageResolution;
      if (replaceImages) comic.logs = [];
      comic.diagnostic = null;
      comic.status = 'generating'; comic.error = null;
      comic.imageProgress = null;
      comic.startedAt = Date.now(); comic.stepStartedAt = comic.startedAt;
      comic.finishedAt = null;
      if (!reimages && !resumeImages) comic.textFinishedAt = null;
      if (regenerate) {
        comic.durationMs = 0;
        delete comic.textUsage;
      }
      comics[body.storyId] ||= {};
      comics[body.storyId][targetStyleId] = comic;
      const [catalog, prices] = await Promise.all([
        getAIModelCatalog({
          includeComfyUI:needsImages && !hasSavedImages && jobSettings.imageProvider === 'comfyui',
        }).catch(() => null),
        needsText ? getModelPriceMap() : null,
      ]);
      if (needsText) snapshotComicModel(comic, 'text', jobSettings.textProvider, jobSettings.textModel, catalog, prices);
      if (needsImages && !hasSavedImages) {
        snapshotComicModel(comic, 'image', jobSettings.imageProvider, jobSettings.imageModel, catalog);
      }
      await persistComics();
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      const textOptions = {
        provider:jobSettings.textProvider, model:jobSettings.textModel,
        apiKey:process.env.NVIDIA_API_KEY, edenApiKey:process.env.EDEN_AI,
        minimaxApiKey:process.env.MINIMAX_API_KEY, pollinationsApiKey:process.env.POLLINATIONS_AI,
        deepseekApiKey:process.env.DEEPSEEK_API_KEY,
        glmApiKey:process.env.GLM_API_KEY,
        opencodeApiKey:process.env.OPENCODE_API_KEY,
        cloudflareAccountId:process.env.CLOUDFLARE_ACCOUNT_ID,
        cloudflareApiToken:process.env.CLOUDFLARE_API_TOKEN,
        timeoutSeconds:jobSettings.textTimeoutSeconds,
        maxOutputTokens:textTokenLimit(jobSettings.textTokenLimits, jobSettings.textProvider, jobSettings.textModel),
      };
      if (needsText) {
        const result = await generateComic({
          story, transcript:body.transcript, ...textOptions,
            retries:jobSettings.comicRetries, systemPrompt:jobSettings.comicPrompt,
             pages:requestedPages, panelsPerPage:aiSettings.comicPanelsPerPage,
             continuityEnabled:jobSettings.comicContinuityEnabled,
             storyFreedom:jobSettings.comicStoryFreedom,
            continuityPrompt:jobSettings.comicContinuityPrompt,
           rulesPrompt:jobSettings.comicRulesPrompt,
           languagePrompt:jobSettings.comicLanguagePrompt,
           formatPrompt:jobSettings.comicFormatPrompt,
           retryPrompt:jobSettings.comicRetryPrompt,
           finalPrompt:jobSettings.comicFinalPrompt,
           proofreadingPrompt:jobSettings.comicProofreadingPrompt,
           mergeProofreading:jobSettings.comicMergeProofreading,
           toneRewriteEnabled:jobSettings.comicToneRewriteEnabled,
           showTextOnVerifyFail:jobSettings.comicShowTextOnVerifyFail,
          signal:controller.signal,
          style:{ ...getComicStyle(targetStyleId), ...{
            textPrompt:jobSettings.comicStylePrompts[targetStyleId].text,
            imagePrompt:jobSettings.comicStylePrompts[targetStyleId].image,
          } },
           tone:{
             ...getComicTone(targetToneId),
             textPrompt:jobSettings.comicTonePrompts[targetToneId].text,
             imagePrompt:jobSettings.comicTonePrompts[targetToneId].image,
          },
          onProgress:async progress => {
            comic.phase = progress.phase;
            comic.attempt = progress.attempt;
            comic.totalAttempts = progress.totalAttempts;
            comic.stepStartedAt = Date.now();
            if (Array.isArray(progress.request?.messages)) {
              const promptCharacters = progress.request.messages.reduce((sum, message) =>
                sum + (typeof message?.content === 'string' ? message.content.length : 0), 0);
              comic.currentRequest = { at:Date.now(), messageCount:progress.request.messages.length,
                promptCharacters, requestCount:progress.requestCount };
              const entries = comicPrompts.get(pendingKey) || [];
              entries.push({ at:Date.now(), phase:progress.phase, attempt:progress.attempt,
                totalAttempts:progress.totalAttempts, messages:progress.request.messages });
              if (entries.length > COMIC_PROMPT_LIMIT) entries.splice(0, entries.length - COMIC_PROMPT_LIMIT);
              comicPrompts.set(pendingKey, entries);
            }
            appendComicLog(comic, {
              stage:'text_generation', provider:providerForModel(jobSettings.textModel, jobSettings.textProvider),
              model:jobSettings.textModel, phase:progress.phase,
              attempt:progress.attempt, totalAttempts:progress.totalAttempts,
              ...(progress.outcome ? { outcome:progress.outcome } : {}),
            });
            comic.updatedAt = Date.now();
            await persistComics();
          },
        });
        if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
        if (result.usage) comic.textUsage = addComicUsage(comic.textUsage, result.usage);
        if (!result.comic) {
          comic.status = hadCompleteComic && result.error !== 'verification_failed' ? 'complete' : 'failed';
          comic.error = result.error; comic.updatedAt = Date.now();
          comic.proofreadingSkipped = false;
          comic.toneRewriteSkipped = false;
          comic.toneRewriteDiagnostic = result.toneRewriteDiagnostic || null;
          comic.diagnostic = result.diagnostic || {
            stage:'text_generation', provider:providerForModel(jobSettings.textModel, jobSettings.textProvider),
            model:jobSettings.textModel, error:result.error,
            phase:comic.phase, attempt:comic.attempt, totalAttempts:comic.totalAttempts,
          };
         appendComicLog(comic, { event:'failed', ...comic.diagnostic });
          throw new Error(result.error);
        }
         comic.styleId = targetStyleId;
         comic.toneId = targetToneId;
         comic.proofreadingSkipped = result.comic.proofreadingSkipped === true;
         comic.toneRewriteSkipped = result.comic.toneRewriteSkipped === true;
         comic.toneRewriteDiagnostic = result.comic.toneRewriteDiagnostic || null;
        comic.pages = result.comic.pages.map(page => ({
          panels:page.panels.map(panel => {
            return { ...panel };
          }),
        }));
        comic.continuity = jobSettings.comicContinuityEnabled ? result.comic.continuity || [] : [];
        comic.panelCount = comic.pages.reduce((sum, page) => sum + page.panels.length, 0);
        comic.phase = 'illustrating';
        comic.textFinishedAt = Date.now();
        comic.currentImage = null;
        comic.stepStartedAt = Date.now();
        await persistComics();
        if (replacedArtworks.length) {
          try { await removeUnreferencedComicImages(replacedArtworks, comics, COMIC_IMAGES_DIR); }
          catch (error) { console.error('Could not clean replaced comic images:', error.message); }
        }
      }
      let panelNumber = 0;
      for (let pageIndex = 0; pageIndex < comic.pages.length; pageIndex++) {
        const page = comic.pages[pageIndex];
        for (let panelIndex = 0; panelIndex < page.panels.length; panelIndex++) {
          if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
          const panel = page.panels[panelIndex];
          panelNumber++;
          if (!panel.artwork) {
            comic.currentImage = panelNumber;
            comic.currentImageProgress = null;
            comic.updatedAt = Date.now();
            comic.stepStartedAt = comic.updatedAt;
            await persistComics();
            const result = await generateComicImage({
              story:jobSettings.comicStoryFreedom === 'unrelated' ? { title:'' } : story,
              panel, provider:jobSettings.imageProvider, accountId:process.env.CLOUDFLARE_ACCOUNT_ID,
              apiToken:process.env.CLOUDFLARE_API_TOKEN, edenApiKey:process.env.EDEN_AI,
              pollinationsApiKey:process.env.POLLINATIONS_AI, minimaxApiKey:process.env.MINIMAX_API_KEY,
              puterAuthToken:process.env.PUTER_AUTH_TOKEN || process.env.PUTER_JS,
              model:jobSettings.imageModel, promptTemplate:jobSettings.imagePrompt,
               textOptions:reimages ? undefined : textOptions,
               reuseImagePrompt:reimages,
              continuityEnabled:jobSettings.comicContinuityEnabled,
              resolution:jobSettings.comicImageResolution,
              sampler:jobSettings.comfyuiSampler, scheduler:jobSettings.comfyuiScheduler,
              steps:jobSettings.comfyuiSteps, cfg:jobSettings.comfyuiCfg,
              timeoutSeconds:jobSettings.comfyuiTimeoutSeconds,
              refine:jobSettings.comfyuiRefinePass,
              continuityPrompt:comicContinuityPrompt(comic.continuity, panel),
              tone:{
                ...getComicTone(targetToneId),
                textPrompt:jobSettings.comicTonePrompts[targetToneId].text,
                imagePrompt:jobSettings.comicTonePrompts[targetToneId].image,
              },
               signal:controller.signal,
               onProgress:progress => {
                 if (Number.isFinite(progress?.percent))
                   comic.currentImageProgress = Math.max(comic.currentImageProgress || 0, progress.percent);
               },
               style:{
                ...getComicStyle(targetStyleId),
                imagePrompt:jobSettings.comicStylePrompts[targetStyleId].image,
              },
            });
            if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
            if (result.artwork) {
              panel.artwork = await storeComicImage(result.artwork, COMIC_IMAGES_DIR);
              if (hasSavedImages) {
                // A single credit cannot describe illustrations drawn by different models.
                if (comic.imageProvider !== jobSettings.imageProvider || comic.imageModel !== jobSettings.imageModel) {
                  comic.imageProvider = comic.imageModel = comic.imageModelName = undefined;
                  comic.imageBilling = null;
                } else {
                  const model = catalog?.image.find(entry => entry.provider === jobSettings.imageProvider
                    && entry.id === jobSettings.imageModel);
                  if (comic.imageBilling !== comicBillingClass(jobSettings.imageProvider, model))
                    comic.imageBilling = null;
                }
              }
              comic.currentImage = null;
              comic.currentImageProgress = null;
              comic.imageProgress = {
                done:comic.pages.reduce((sum, page) => sum + page.panels.filter(panel => panel.artwork).length, 0),
                total:comic.pages.reduce((sum, page) => sum + page.panels.length, 0),
              };
              comic.updatedAt = Date.now();
              await persistComics();
              continue;
            }
            comic.status = 'failed'; comic.error = result.error; comic.updatedAt = Date.now();
            comic.currentImageProgress = null;
            comic.imageProgress = null;
            comic.diagnostic = {
              stage:'image_generation', provider:providerForModel(jobSettings.imageModel, jobSettings.imageProvider),
              model:jobSettings.imageModel, error:result.error,
              ...(result.error === 'comfyui_error' ? { comfyui:result.diagnostic } : {}),
              ...(result.httpStatus ? { httpStatus:result.httpStatus } : {}),
              ...(result.retryAfterSeconds ? { retryAfterSeconds:result.retryAfterSeconds } : {}),
            };
            appendComicLog(comic, { event:'failed', ...comic.diagnostic });
            throw new Error(result.error);
          }
        }
      }
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      comic.status = 'complete'; comic.phase = 'complete'; comic.currentImage = null; comic.imageProgress = null; comic.updatedAt = Date.now();
      closeComicRun(comic);
      await persistComics();
      if (reimages && replacedArtworks.length) {
        try { await removeUnreferencedComicImages(replacedArtworks, comics, COMIC_IMAGES_DIR); }
        catch (error) { console.error('Could not clean replaced comic images:', error.message); }
      }
      return comic;
    })().catch(async e => {
      const comic = comics[body.storyId]?.[targetStyleId];
      if (comic) {
        if (comic.finishedAt == null) closeComicRun(comic);
        if (beforeReimages) {
          const replacements = comicArtworks(comic);
          const error = comic.error || (controller.signal.aborted ? 'cancelled' : 'provider_unavailable');
          const restored = { ...beforeReimages, error, diagnostic:comic.diagnostic, logs:comic.logs };
          comics[body.storyId][targetStyleId] = restored;
          try {
            await persistComics();
            await removeUnreferencedComicImages(replacements, comics, COMIC_IMAGES_DIR);
          } catch (error) { console.error('Could not restore comic images:', error.message); }
          throw e;
        } else if (previousComplete && comic.pages === previousComplete.pages) {
          // A replacement that never produced text must not relabel the old pages.
          comic.error ||= controller.signal.aborted ? 'cancelled' : 'provider_unavailable';
          for (const field of ['startedAt', 'textFinishedAt', 'finishedAt', 'durationMs', 'imageProgress',
            'textModel', 'textProvider', 'textModelName', 'textBilling', 'textPrice', 'textUsage',
            'imageModel', 'imageProvider', 'imageModelName', 'imageBilling', 'imageResolution', 'imageUnitPrice']) {
            comic[field] = previousComplete[field];
          }
          if (comic.error !== 'verification_failed') comic.status = 'complete';
        } else if (comic.status === 'generating' && (controller.signal.aborted || e.name === 'AbortError')) {
          comic.status = 'cancelled';
          comic.error = 'cancelled';
          comic.phase = 'cancelled';
          comic.currentImage = null;
          comic.imageProgress = null;
          appendComicLog(comic, { event:'cancelled', phase:comic.phase });
        } else if (comic.status === 'generating') {
          comic.status = 'failed'; comic.error = 'provider_unavailable'; comic.updatedAt = Date.now();
          comic.imageProgress = null;
          comic.diagnostic = {
            stage:comic.phase === 'illustrating' ? 'image_generation' : 'text_generation',
            provider:providerForModel(comic.phase === 'illustrating' ? comic.imageModel : comic.textModel,
              comic.phase === 'illustrating' ? comic.imageProvider : comic.textProvider),
            model:comic.phase === 'illustrating' ? comic.imageModel : comic.textModel,
            error:'provider_unavailable', exception:e.name,
            message:String(e.message || '').replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 240),
          };
          appendComicLog(comic, { event:'failed', ...comic.diagnostic });
        }
        comic.updatedAt = Date.now();
        try { await persistComics(); } catch {}
      }
      throw e;
    });
    comicPending.set(pendingKey, pending);
    comicControllers.set(pendingKey, controller);
    pending.finally(() => {
      comicPending.delete(pendingKey);
      comicControllers.delete(pendingKey);
      comicPrompts.delete(pendingKey);
    }).catch(() => {});
    pending.catch(e => console.error('Comic generation failed:', e.message));
    return send(res, 202, { comic:comicView(comics[body.storyId]?.[targetStyleId]) });
  }
  if (url.pathname === '/api/videos/estimate' && req.method === 'GET') {
    const requested = url.searchParams.get('seconds');
    const seconds = requested === null ? aiSettings.videoSeconds : Number(requested);
    if (!isVideoSeconds(seconds)) return send(res, 400, { error:'bad_seconds' });
    const catalog = await getVideoModelCatalog({ includeLocal:aiSettings.videoProvider === 'comfyui' });
    const model = findVideoModel(catalog.video, aiSettings.videoProvider, aiSettings.videoModel);
    const plan = model && planVideoClips(seconds, model);
    if (!plan) return send(res, 503, { error:'video_model_unavailable' });
    const soundtrack = model.provider === 'comfyui'
      ? planSoundtracks(aiSettings.videoSoundtrack, catalog.soundtrack, plan.clipSeconds,
        { apiKey:process.env.POLLINATIONS_AI, muxAvailable:soundtrackMuxAvailable() }) : null;
    return send(res, 200, {
      provider:aiSettings.videoProvider, model:model.id, modelName:model.name, resolution:model.resolution,
      ...plan,
      ...(soundtrack ? { silent:!soundtrack.error && !Object.keys(soundtrack.tracks || {}).length,
        videoEstimatedUsd:plan.estimatedUsd,
        soundtrackEstimatedUsd:!Number.isFinite(soundtrack.estimatedUsd) ? null
          : Math.round(soundtrack.estimatedUsd * plan.clips * 10000) / 10000,
        estimatedUsd:!Number.isFinite(soundtrack.estimatedUsd) ? null
          : Math.round((plan.estimatedUsd + soundtrack.estimatedUsd * plan.clips) * 10000) / 10000,
        soundtrackError:soundtrack.error || null } : {}),
      configured:videoProviderConfigured(aiSettings.videoProvider) && model.available !== false && !soundtrack?.error,
      ...(soundtrack ? { unavailableReason:model.available === false
        ? model.reason || 'comfyui_unavailable' : soundtrack.error || null } : {}),
      sound:model.sound,
    });
  }
  if (url.pathname === '/api/videos') {
    if (req.method === 'GET') {
      const storyId = url.searchParams.get('story');
      const styleId = url.searchParams.get('style');
      if (storyId) {
        if (styleId && isVideoStyle(styleId)) {
          return send(res, 200, { video:videoView(videos[storyId]?.[styleId] || null) });
        }
        const variants = Object.fromEntries(Object.entries(videos[storyId] || {})
          .map(([style, item]) => [style, videoView(item)]));
        return send(res, 200, {
          video:Object.values(variants).find(item => item.status === 'complete')
            || Object.values(variants)[0] || null,
          videos:variants,
        });
      }
      const stats = new Map(await Promise.all(Object.keys(videos).map(async storyId =>
        [storyId, await generatedVideoStats(storyId)])));
      return send(res, 200, { videos:Object.values(videos).flatMap(variants =>
        Object.values(variants || {}).filter(item => item.status === 'complete').map(item => {
          const stat = stats.get(item.storyId) || { generatedVideoCount:0, generatedAt:0 };
          return {
            storyId:item.storyId, storyTitle:item.storyTitle, sourceVersionId:item.sourceVersionId,
            styleId:item.styleId || DEFAULT_VIDEO_STYLE,
            updatedAt:item.updatedAt,
            createdAt:item.createdAt,
            generatedAt:stat.generatedAt,
            generatedVideoCount:stat.generatedVideoCount,
          };
        })) });
    }
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'GET, POST' });
    const origin = req.headers.origin;
    if ((origin && origin !== `http://${req.headers.host}` && origin !== `https://${req.headers.host}`)
        || !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
      return send(res, 403, { error:'origin' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    if (typeof body.storyId !== 'string') return send(res, 400, { error:'bad' });
    const story = quizStories.get(body.storyId);
    if (!story) return send(res, 404, { error:'not_found' });
    const version = typeof body.versionId === 'string' ? castVersions.get(body.versionId) : null;
    if (!version || version.storyId !== story.id) return send(res, 404, { error:'not_found' });
    if (body.styleId !== undefined && !isVideoStyle(body.styleId)) return send(res, 400, { error:'bad_style' });
    const targetStyleId = body.styleId || DEFAULT_VIDEO_STYLE;
    const pendingKey = videoKey(body.storyId, targetStyleId);
    if (body.action === 'cancel') {
      const existing = videos[body.storyId]?.[targetStyleId];
      const controller = videoControllers.get(pendingKey);
      if (!controller || !existing || existing.status !== 'generating')
        return send(res, 409, { error:'video_not_generating' });
      controller.abort();
      return send(res, 202, { video:videoView(existing) });
    }
    if (!videoStorageSafe) return send(res, 503, { error:'video_storage_unavailable' });
    // Reserve before looking up the record: catalog discovery and transcript writes both yield.
    // Cancellation bypasses this reservation so an active generation remains cancellable.
    if (videoReservations.has(pendingKey)) return send(res, 409, { error:'video_generating' });
    videoReservations.add(pendingKey);
    try {
    const existing = videos[body.storyId]?.[targetStyleId];
    if (body.action === 'delete') {
      if (!existing) return send(res, 404, { error:'not_found' });
      if (existing.status === 'generating' || videoPending.has(pendingKey))
        return send(res, 409, { error:'video_generating' });
      const removedFiles = (existing.clips || []).map(clip => clip.file).filter(Boolean);
      const releaseDeletedFiles = videoFileProtection.protect(removedFiles);
      try {
      try { await videoJournal.record(removedFiles); }
      catch (error) {
        console.error('Could not journal story video deletion:', error.message);
        return send(res, 500, { error:'video_storage_unavailable' });
      }
      delete videos[body.storyId][targetStyleId];
      if (!Object.keys(videos[body.storyId]).length) delete videos[body.storyId];
      try { await persistVideos(); }
      catch (error) {
        videos[body.storyId] ||= {};
        videos[body.storyId][targetStyleId] = existing;
        console.error('Could not delete story video:', error.message);
        return send(res, 500, { error:'video_storage_unavailable' });
      }
      } finally { releaseDeletedFiles(); }
      await removeUnreferencedStoryVideos(removedFiles, videos, STORY_VIDEOS_DIR, videoFileProtection);
      return send(res, 200, { video:null });
    }
    if (body.action && body.action !== 'regenerate') return send(res, 400, { error:'bad' });
    const regenerate = body.action === 'regenerate';
    if (existing?.status === 'complete' && !regenerate) return send(res, 200, { video:videoView(existing) });
    if (regenerate && (existing?.status === 'generating' || videoPending.has(pendingKey)))
      return send(res, 409, { error:'video_generating' });
    // Every generation costs money at the provider, so the page has to confirm the estimate first.
    if (body.confirmed !== true) return send(res, 400, { error:'confirmation_required' });
    if (!videoProviderConfigured(aiSettings.videoProvider)) return send(res, 503, { error:'video_not_configured' });
    const catalog = await getVideoModelCatalog({ includeLocal:aiSettings.videoProvider === 'comfyui' });
    const model = findVideoModel(catalog.video, aiSettings.videoProvider, aiSettings.videoModel);
    const plan = model && planVideoClips(aiSettings.videoSeconds, model);
    if (!plan || model.available === false) return send(res, 503, { error:'video_model_unavailable' });
    const soundtrack = model.provider === 'comfyui'
      ? planSoundtracks(aiSettings.videoSoundtrack, catalog.soundtrack, plan.clipSeconds,
        { apiKey:process.env.POLLINATIONS_AI, muxAvailable:soundtrackMuxAvailable() }) : null;
    if (soundtrack?.error) return send(res, 503, soundtrack);
    const estimatedUsd = soundtrack
      ? Number.isFinite(soundtrack.estimatedUsd)
        ? Math.round((plan.estimatedUsd + soundtrack.estimatedUsd * plan.clips) * 10000) / 10000
        : null
      : plan.estimatedUsd;
    const soundtrackSignature = soundtrack ? JSON.stringify(soundtrack.tracks) : null;
    if (!regenerate && (model.provider === 'comfyui' || existing?.provider === 'comfyui')
        && existing?.clips?.some(clip => clip.file)
        && (existing.provider !== model.provider || existing.model !== model.id
          || (existing.soundtrackSignature || null) !== soundtrackSignature))
      return send(res, 409, { error:'video_settings_changed' });
    // The script is reused only when it still has one scene per planned clip.
    const needsScript = regenerate || !existing?.scenes?.length || existing.scenes.length !== plan.clips;
    if (needsScript && (typeof body.transcript !== 'string'
        || body.transcript.length < 40 || body.transcript.length > 100000))
      return send(res, 422, { error:'transcription_required' });
    if (typeof body.transcript === 'string') {
      try {
        await saveTranscript(version, body.transcript, version.links.some(link => link.type === 'youtube')
          && !version.links.some(link => link.type === 'audio' || link.type === 'archive')
          ? 'youtube-captions' : 'cloudflare-whisper');
      } catch (error) {
        console.error('Could not save transcript:', error.message);
        return send(res, 500, { error:'transcript_storage_unavailable' });
      }
    }
    if (videoPending.has(pendingKey)) return send(res, 202, { video:videoView(existing) });
    const jobSettings = { ...aiSettings };
    const hasRegenerationBackup = Boolean(existing)
      && (regenerate || (needsScript && existing.clips?.some(clip => clip.file)));
    const releasePreviousFiles = hasRegenerationBackup
      ? videoFileProtection.protect((existing.clips || []).map(clip => clip.file).filter(Boolean))
      : () => {};
    const stagedCandidates = new Set();
    const stagedReleases = [];
    const releaseStagedFiles = () => {
      for (const release of stagedReleases.splice(0)) release();
    };
    const controller = new AbortController();
    const pending = (async () => {
      const video = hasRegenerationBackup ? {
        ...structuredClone(existing), previousVideo:structuredClone(existing), scenes:[], clips:[],
      } : videos[body.storyId]?.[targetStyleId] || {
        storyId:body.storyId, storyTitle:story.title, sourceVersionId:version.id,
        styleId:targetStyleId, status:'generating', scenes:[], clips:[],
        createdAt:Date.now(), updatedAt:Date.now(),
      };
      video.sourceVersionId ||= version.id;
      video.styleId = targetStyleId;
      video.provider = jobSettings.videoProvider;
      video.soundtrackSignature = soundtrackSignature;
      video.model = model.id;
      video.modelName = model.name;
      video.resolution = model.resolution;
      video.textModel = jobSettings.textModel;
      video.textProvider = jobSettings.textProvider;
      video.requestedSeconds = jobSettings.videoSeconds;
      video.plan = {
        clips:plan.clips, clipSeconds:plan.clipSeconds, totalSeconds:plan.totalSeconds,
        estimatedUsd,
      };
      video.estimatedUsd = estimatedUsd;
      if (regenerate) video.logs = [];
      video.diagnostic = null;
      video.status = 'generating'; video.error = null;
      // One clock for the whole run, so the client can show the time spent in every stage.
      const runStartedAt = Date.now();
      video.phase = needsScript ? 'script' : 'clips';
      video.currentClip = null;
      video.timing = {
        startedAt:runStartedAt,
        scriptStartedAt:needsScript ? runStartedAt : null,
        scriptFinishedAt:null,
        clipsStartedAt:needsScript ? null : runStartedAt,
        finishedAt:null,
      };
      videos[body.storyId] ||= {};
      videos[body.storyId][targetStyleId] = video;
      await persistVideos();
      if (needsScript) {
        video.phase = 'script';
        video.attempt = null;
        video.totalAttempts = null;
        const result = await generateVideoScript({
          story, transcript:body.transcript, clipCount:plan.clips, clipSeconds:plan.clipSeconds,
          provider:jobSettings.textProvider, model:jobSettings.textModel,
          apiKey:process.env.NVIDIA_API_KEY, edenApiKey:process.env.EDEN_AI,
          minimaxApiKey:process.env.MINIMAX_API_KEY, pollinationsApiKey:process.env.POLLINATIONS_AI,
          deepseekApiKey:process.env.DEEPSEEK_API_KEY,
          glmApiKey:process.env.GLM_API_KEY,
          opencodeApiKey:process.env.OPENCODE_API_KEY,
          cloudflareAccountId:process.env.CLOUDFLARE_ACCOUNT_ID,
          cloudflareApiToken:process.env.CLOUDFLARE_API_TOKEN,
          retries:jobSettings.comicRetries, timeoutSeconds:jobSettings.textTimeoutSeconds,
          maxOutputTokens:textTokenLimit(jobSettings.textTokenLimits, jobSettings.textProvider, jobSettings.textModel),
          signal:controller.signal,
          onProgress:async progress => {
            video.attempt = progress.attempt;
            video.totalAttempts = progress.totalAttempts;
            appendVideoLog(video, {
              stage:'text_generation', provider:jobSettings.textProvider, model:jobSettings.textModel,
              phase:progress.phase, attempt:progress.attempt, totalAttempts:progress.totalAttempts,
            });
            video.updatedAt = Date.now();
            await persistVideos();
          },
        });
        if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
        if (!result.scenes) {
          if (!hasRegenerationBackup) video.status = 'failed';
          video.error = result.error;
          video.updatedAt = Date.now();
          video.timing.finishedAt = video.updatedAt;
          video.diagnostic = result.diagnostic || {
            stage:'text_generation', provider:jobSettings.textProvider, model:jobSettings.textModel,
            error:result.error, phase:video.phase,
          };
          appendVideoLog(video, { event:'failed', ...video.diagnostic });
          await persistVideos();
          throw new Error(result.error);
        }
        const replacedFiles = (video.clips || []).map(clip => clip.file).filter(Boolean);
        await videoJournal.record(replacedFiles);
        const style = getVideoStyle(targetStyleId);
        video.continuity = result.continuity || '';
        video.scenes = result.scenes;
        video.clips = result.scenes.map((scene, index) => ({
          index,
          text:scene.text,
          prompt:buildVideoPrompt({ style, visual:scene.visual, continuity:video.continuity }),
          seconds:plan.clipSeconds,
          status:'pending',
        }));
        video.phase = 'clips';
        video.currentClip = null;
        video.timing.scriptFinishedAt = Date.now();
        video.timing.clipsStartedAt = video.timing.scriptFinishedAt;
        await persistVideos();
        if (replacedFiles.length) {
          try { await removeUnreferencedStoryVideos(replacedFiles, videos, STORY_VIDEOS_DIR, videoFileProtection); }
          catch (error) { console.error('Could not clean replaced story videos:', error.message); }
        }
      }
      for (let index = 0; index < video.clips.length; index++) {
        if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
        const clip = video.clips[index];
        if (clip.file && clip.seconds === plan.clipSeconds) continue;
        video.phase = 'clips';
        video.currentClip = index + 1;
        video.updatedAt = Date.now();
        clip.startedAt = video.updatedAt;
        await persistVideos();
        const result = await generateStoryVideoClip({
          model, prompt:clip.prompt, seconds:clip.seconds,
          pollinationsApiKey:process.env.POLLINATIONS_AI, minimaxApiKey:process.env.MINIMAX_API_KEY,
          edenApiKey:process.env.EDEN_AI, cloudflareAccountId:process.env.CLOUDFLARE_ACCOUNT_ID,
          cloudflareApiToken:process.env.CLOUDFLARE_API_TOKEN,
          videoSoundtrack:soundtrack?.tracks,
          signal:controller.signal,
        });
        if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
        const stored = result.error ? result
          : await storeStoryVideo(result, STORY_VIDEOS_DIR, {
            signal:controller.signal,
            beforePublish:async file => {
              const release = videoFileProtection.protect([file]);
              stagedReleases.push(release);
              stagedCandidates.add(file);
              await videoJournal.record([file]);
            },
          });
        if (stored.error) {
          if (!hasRegenerationBackup) video.status = 'failed';
          video.error = stored.error;
          video.updatedAt = Date.now();
          video.diagnostic = {
            stage:'video_generation', provider:model.provider, model:model.id, error:stored.error,
            clip:index + 1,
            ...(stored.httpStatus ? { httpStatus:stored.httpStatus } : {}),
            ...(stored.retryAfterSeconds ? { retryAfterSeconds:stored.retryAfterSeconds } : {}),
            ...(stored.providerStatus ? { providerStatus:stored.providerStatus } : {}),
            ...(stored.exception ? { exception:stored.exception } : {}),
            ...(stored.message ? { message:stored.message } : {}),
            ...(stored.diagnostic ? { detail:stored.diagnostic } : {}),
          };
          appendVideoLog(video, { event:'failed', ...video.diagnostic });
          await persistVideos();
          throw new Error(stored.error);
        }
        clip.file = stored.file;
        clip.status = 'ready';
        clip.bytes = stored.bytes;
        clip.finishedAt = Date.now();
        video.currentClip = null;
        video.updatedAt = clip.finishedAt;
        await persistVideos();
      }
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      video.status = 'complete'; video.phase = 'complete'; video.currentClip = null;
      video.error = null; video.updatedAt = Date.now();
      video.timing.finishedAt = video.updatedAt;
      const previousVideo = video.previousVideo;
      if (previousVideo) await videoJournal.record((previousVideo.clips || []).map(clip => clip.file).filter(Boolean));
      delete video.previousVideo;
      // The old record remains embedded in the last durable snapshot until this write succeeds.
      await persistVideos();
      releasePreviousFiles();
      releaseStagedFiles();
      if (previousVideo) {
        try {
          await removeUnreferencedStoryVideos((previousVideo.clips || []).map(clip => clip.file).filter(Boolean),
            videos, STORY_VIDEOS_DIR, videoFileProtection);
        } catch (error) { console.error('Could not clean replaced story videos:', error.message); }
      }
      return video;
    })().catch(async e => {
      const video = videos[body.storyId]?.[targetStyleId];
      if (hasRegenerationBackup && video) {
        const stagedFiles = [...stagedCandidates, ...(video.clips || []).map(clip => clip.file).filter(Boolean)];
        const cancelled = controller.signal.aborted || e.name === 'AbortError';
        const restored = {
          ...existing, error:cancelled ? 'cancelled' : video.error || 'provider_unavailable',
          diagnostic:video.diagnostic || null, updatedAt:Date.now(),
        };
        videos[body.storyId][targetStyleId] = restored;
        try {
          await persistVideos();
          releasePreviousFiles();
          releaseStagedFiles();
          await removeUnreferencedStoryVideos(stagedFiles, videos, STORY_VIDEOS_DIR, videoFileProtection);
        } catch (error) { console.error('Could not restore story video:', error.message); }
        throw e;
      }
      if (video && video.status === 'generating') {
        if (controller.signal.aborted || e.name === 'AbortError') {
          video.status = 'cancelled';
          video.error = 'cancelled';
          video.phase = 'cancelled';
          video.currentClip = null;
          appendVideoLog(video, { event:'cancelled', phase:video.phase });
        } else {
          const storage = ['ENOSPC', 'EACCES', 'EPERM', 'EROFS', 'EMFILE', 'ENFILE'].includes(e.code);
          video.status = 'failed';
          video.error = storage ? 'video_storage_unavailable' : 'provider_unavailable';
          video.diagnostic = {
            stage:video.phase === 'clips' ? 'video_generation' : 'text_generation',
            provider:video.phase === 'clips' ? video.provider : video.textProvider,
            model:video.phase === 'clips' ? video.model : video.textModel,
            error:video.error, exception:e.name,
            message:String(e.message || '').replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 240),
          };
          appendVideoLog(video, { event:'failed', ...video.diagnostic });
        }
        video.updatedAt = Date.now();
        if (video.timing) video.timing.finishedAt = video.updatedAt;
        try { await persistVideos(); } catch {}
      }
      throw e;
    });
    videoPending.set(pendingKey, pending);
    videoControllers.set(pendingKey, controller);
    pending.finally(() => {
      releasePreviousFiles();
      releaseStagedFiles();
      videoPending.delete(pendingKey);
      videoControllers.delete(pendingKey);
    }).catch(() => {});
    pending.catch(e => console.error('Story video generation failed:', e.message));
    return send(res, 202, { video:videoView(videos[body.storyId]?.[targetStyleId]) });
    } finally {
      videoReservations.delete(pendingKey);
    }
  }
  if (url.pathname === '/api/shared') {
    if (req.method === 'GET') return send(res, 200, shared);
    if (req.method !== 'POST') return send(res, 405, { error:'method' }, { allow:'GET, POST' });
    let body;
    try { body = await requestBody(req); } catch { return send(res, 400, { error:'bad' }); }
    if (!Array.isArray(body.ops) || body.ops.length > 500) return send(res, 400, { error:'bad' });
    for (const op of body.ops) {
      if (!op || !Number.isFinite(op.at) || op.at <= 0
          || !['favorite', 'position', 'history', 'continue', 'clearHistory', 'comicStyleLike'].includes(op.type)
          || (op.type !== 'comicStyleLike' && (typeof op.id !== 'string' || op.id.length > 300))
          || (op.type === 'favorite' && (!sharedKeys.includes(op.key) || typeof op.value !== 'boolean'))
          || (op.type === 'continue' && typeof op.value !== 'boolean')
          || (op.type === 'comicStyleLike' && (
            typeof op.storyId !== 'string' || !op.storyId.trim() || op.storyId.length > 300
            || !isComicStyle(op.styleId) || typeof op.value !== 'boolean'
          ))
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
        const hidden = shared.continueHidden[op.id];
        if (!hidden || hidden.at < op.at) shared.continueHidden[op.id] = { hidden:false, at:op.at };
      } else if (op.type === 'continue') {
        const existing = shared.continueHidden[op.id];
        if (!existing || existing.at < op.at)
          shared.continueHidden[op.id] = { hidden:op.value, at:op.at };
      } else if (op.type === 'comicStyleLike') {
        const storyLikes = shared.comicStyleLikes[op.storyId] ||= {};
        const existing = storyLikes[op.styleId];
        if (!existing || existing.at < op.at)
          storyLikes[op.styleId] = { value:op.value, at:op.at };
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
