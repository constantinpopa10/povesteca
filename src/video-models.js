// Text-to-video models that generate sound and publish a price, so a story video can always show
// an estimated cost before it is generated. Every entry declares how its sound is obtained. Ids
// are the ones each provider's own API expects.
// Prices are US dollars, read from the providers' own catalogs and pricing pages on 17 December 2026.
export const VIDEO_PROVIDERS = Object.freeze([
  { id:'pollinations', name:'Pollinations AI' },
  { id:'minimax', name:'MiniMax' },
  { id:'edenai', name:'EdenAI' },
  { id:'cloudflare', name:'Cloudflare Workers AI' },
  { id:'comfyui', name:'ComfyUI (local)' },
  // Codex CLI and Antigravity CLI are listed because the administration asks for them. Neither
  // offers a text-to-video model, so neither ever has a selectable model.
  { id:'codex-cli', name:'Codex CLI' },
  { id:'antigravity-cli', name:'Antigravity CLI' },
]);

export const DEFAULT_VIDEO_PROVIDER = 'pollinations';
// Kling 4.0 Flash accepts exactly five seconds at 720p, generates sound and has a published price.
export const DEFAULT_VIDEO_MODEL = 'kwaivgi/kling-v4.0-flash';
export const DEFAULT_VIDEO_SECONDS = 5;
export const VIDEO_SECONDS_LIMIT = 60;
export const VIDEO_MAX_CLIPS = 20;
export const VIDEO_ASPECT_RATIO = '16:9';
export const VIDEO_MAX_CLIP_BYTES = 40_000_000;

// sound says how a clip gets its sound: 'requested' when the provider's API has a switch for it and
// the request turns it on, 'native' when the API has none for that model and the provider's own
// documentation says the clip always comes with a sound track. A model that declares neither is
// not offered.
const videoModel = (provider, id, name, sound, extra) => Object.freeze({
  provider, id, name, sound,
  resolution:'720p', minSeconds:1, maxSeconds:15, durations:null,
  usdPerSecond:null, usdPerAudioSecond:0, usdPerVideo:null,
  ...extra,
});

// Fallback list for Pollinations, used when its public catalog cannot be read. The live catalog
// replaces it, with the same filter (sound, per-second price at 720p or 768p, not down).
export const POLLINATIONS_VIDEO_MODELS = Object.freeze([
  videoModel('pollinations', 'kwaivgi/kling-v4.0-flash', 'Kling 4.0 Flash', 'requested', { minSeconds:3, maxSeconds:20, usdPerSecond:0.094 }),
  videoModel('pollinations', 'black-forest-labs/flux-3.1-video', 'FLUX 3.1 Video', 'requested', { minSeconds:5, maxSeconds:20, usdPerSecond:0.06 }),
  videoModel('pollinations', 'lightricks/ltx-2.5-fast', 'LTX 2.5 Fast', 'requested', { minSeconds:6, maxSeconds:20, durations:[6, 8, 10, 12, 14, 16, 18, 20], usdPerSecond:0.03 }),
  videoModel('pollinations', 'lightricks/ltx-2.5-pro', 'LTX 2.5 Pro', 'requested', { minSeconds:6, maxSeconds:10, durations:[6, 8, 10], usdPerSecond:0.12 }),
  videoModel('pollinations', 'black-forest-labs/flux-3-max', 'FLUX 3 Max', 'requested', { minSeconds:5, maxSeconds:20, usdPerSecond:0.17 }),
  videoModel('pollinations', 'x-ai/grok-imagine-video-1.5', 'Grok Imagine Video 1.5', 'requested', { minSeconds:1, maxSeconds:15, usdPerSecond:0.14 }),
  videoModel('pollinations', 'alibaba/wan-3.0', 'Wan 3.0', 'requested', { minSeconds:2, maxSeconds:15, usdPerSecond:0.14 }),
  videoModel('pollinations', 'alibaba/wan-2.7', 'Wan 2.7', 'requested', { minSeconds:5, maxSeconds:15, durations:[5, 10, 15], usdPerSecond:0.1 }),
  videoModel('pollinations', 'alibaba/wan-2.6', 'Wan 2.6', 'requested', { minSeconds:5, maxSeconds:15, durations:[5, 10, 15], usdPerSecond:0.1 }),
  videoModel('pollinations', 'alibaba/happywan', 'HappyWAN', 'requested', { minSeconds:2, maxSeconds:15, usdPerSecond:0.1 }),
  videoModel('pollinations', 'alibaba/happywan-prime', 'HappyWAN Prime', 'requested', { minSeconds:2, maxSeconds:30, usdPerSecond:0.14 }),
  videoModel('pollinations', 'kwaivgi/kling-v3.0-std', 'Kling 3.0 Standard', 'requested', { minSeconds:3, maxSeconds:15, usdPerSecond:0.084, usdPerAudioSecond:0.042 }),
  videoModel('pollinations', 'bytedance/seedance-2.0', 'Seedance 2.0', 'requested', { minSeconds:4, maxSeconds:15, usdPerSecond:0.18 }),
  videoModel('pollinations', 'bytedance/seedance-2.0-mini', 'Seedance 2.0 Mini', 'requested', { minSeconds:4, maxSeconds:10, usdPerSecond:0.09 }),
  videoModel('pollinations', 'bytedance/seedance-2.5', 'Seedance 2.5', 'requested', { minSeconds:4, maxSeconds:4, durations:[4], usdPerSecond:0.2312 }),
  videoModel('pollinations', 'google/veo-3.1-fast', 'Veo 3.1 Fast', 'requested', { minSeconds:4, maxSeconds:8, durations:[4, 6, 8], usdPerSecond:0.08, usdPerAudioSecond:0.02 }),
  videoModel('pollinations', 'minimax/minimax-h3', 'MiniMax H3', 'requested', { resolution:'768p', minSeconds:5, maxSeconds:5, durations:[5], usdPerSecond:0.06 }),
]);

// Durations documented as fixed choices for models whose catalog entry gives only a range. An
// allowed_durations list in the catalog wins over this.
const POLLINATIONS_DURATIONS = Object.freeze({
  'google/veo-3.1-fast':[4, 6, 8],
  'bytedance/seedance-2.5':[4],
  'minimax/minimax-h3':[5],
  'minimax/minimax-h3-max':[5, 10, 15],
  'minimax/minimax-h3-max-turbo':[5, 10, 15],
  'alibaba/wan-2.6':[5, 10, 15],
  'alibaba/wan-2.7':[5, 10, 15],
});

// MiniMax has no 720p step; 768P is the closest one, and its price is the published 768P price.
export const MINIMAX_VIDEO_MODELS = Object.freeze([
  videoModel('minimax', 'minimax:MiniMax-H3', 'MiniMax H3', 'requested', { resolution:'768P', minSeconds:4, maxSeconds:15, usdPerSecond:0.08 }),
  videoModel('minimax', 'minimax:MiniMax-H3-Highspeed', 'MiniMax H3 Highspeed', 'requested', { resolution:'768P', minSeconds:4, maxSeconds:15, usdPerSecond:0.06 }),
  videoModel('minimax', 'minimax:MiniMax-H3-Lite', 'MiniMax H3 Lite', 'requested', { resolution:'768P', minSeconds:4, maxSeconds:15, usdPerSecond:0.04 }),
  videoModel('minimax', 'minimax:MiniMax-H3-Max', 'MiniMax H3 Max', 'requested', { resolution:'768P', minSeconds:5, maxSeconds:15, usdPerSecond:0.08 }),
  videoModel('minimax', 'minimax:MiniMax-H3-Max-Turbo', 'MiniMax H3 Max Turbo', 'requested', { resolution:'768P', minSeconds:5, maxSeconds:15, usdPerSecond:0.04 }),
  videoModel('minimax', 'minimax:MiniMax-H3-MG', 'MiniMax H3 MG', 'requested', { resolution:'768P', minSeconds:4, maxSeconds:15, usdPerSecond:0.04 }),
  videoModel('minimax', 'minimax:MiniMax-H3-NC', 'MiniMax H3 NC', 'requested', { resolution:'768P', minSeconds:4, maxSeconds:15, usdPerSecond:0.03 }),
]);

// Cloudflare's unified catalog; each model takes its own input shape, so shape says which one.
// The MiniMax models are left out: their input schema has no sound switch and their page says
// nothing about sound, so a clip from them can neither be asked for sound nor confirmed to have it.
export const CLOUDFLARE_VIDEO_MODELS = Object.freeze([
  videoModel('cloudflare', 'vidu/q3-pro', 'Vidu Q3 Pro', 'requested', { shape:'vidu', minSeconds:1, maxSeconds:16, usdPerSecond:0.125 }),
  videoModel('cloudflare', 'xai/grok-imagine-video', 'Grok Imagine Video', 'native', { shape:'grok', minSeconds:1, maxSeconds:15, usdPerSecond:0.07 }),
  videoModel('cloudflare', 'google/veo-3.1-fast', 'Veo 3.1 Fast', 'requested', { shape:'veo', minSeconds:4, maxSeconds:8, durations:[4, 6, 8], usdPerSecond:0.08, usdPerAudioSecond:0.02 }),
  videoModel('cloudflare', 'black-forest-labs/flux-3-video', 'FLUX 3 Video', 'requested', { shape:'flux', resolution:'hd', minSeconds:5, maxSeconds:20, usdPerVideo:0.15 }),
  videoModel('cloudflare', 'lightricks/ltx-2-3-fast', 'LTX 2.3 Fast', 'requested', { shape:'ltx', resolution:'1280x720', minSeconds:6, maxSeconds:20, durations:[6, 8, 10, 12, 14, 16, 18, 20], usdPerSecond:0.03 }),
]);

// EdenAI's request takes no sound parameter for xAI and rejects unknown fields, so the sound comes
// from the model itself: xAI documents that its videos include an audio track by default.
export const EDENAI_VIDEO_MODELS = Object.freeze([
  videoModel('edenai', 'edenai:xai/grok-imagine-video-1.5', 'xAI · Grok Imagine Video 1.5', 'native', { resolution:'1280x720', minSeconds:1, maxSeconds:15, usdPerSecond:0.25 }),
]);

// Encoded duration is frames / fps, not the interval between the first and last frame.
export const COMFYUI_VIDEO_MODELS = Object.freeze([
  videoModel('comfyui', 'wan-2.1-t2v-1.3b', 'Wan 2.1 T2V 1.3B', 'separate', {
    resolution:'832×480', minSeconds:81 / 16, maxSeconds:81 / 16, durations:[81 / 16],
    usdPerVideo:0,
  }),
  videoModel('comfyui', 'wan-2.2-ti2v-5b', 'Wan 2.2 TI2V 5B', 'separate', {
    resolution:'832×480', minSeconds:121 / 24, maxSeconds:121 / 24, durations:[121 / 24],
    usdPerVideo:0,
  }),
  videoModel('comfyui', 'cogvideox-2b', 'CogVideoX 2B', 'separate', {
    resolution:'720×480', minSeconds:49 / 8, maxSeconds:49 / 8, durations:[49 / 8],
    usdPerVideo:0, available:false, reason:'cogvideox_wrapper_unavailable',
  }),
]);

export const STATIC_VIDEO_MODELS = Object.freeze([
  ...POLLINATIONS_VIDEO_MODELS, ...MINIMAX_VIDEO_MODELS, ...CLOUDFLARE_VIDEO_MODELS, ...EDENAI_VIDEO_MODELS,
  ...COMFYUI_VIDEO_MODELS,
]);

const VIDEO_MODEL_RULES = Object.freeze({
  pollinations:/^[a-z0-9][a-z0-9._:\/-]{1,200}$/i,
  minimax:/^minimax:MiniMax-H3(?:-(?:Highspeed|Lite|Max|Max-Turbo|MG|NC))?$/,
  edenai:/^edenai:[a-z0-9][a-z0-9._-]{0,80}\/[a-z0-9][a-z0-9._-]{0,120}$/i,
  cloudflare:/^[a-z0-9][a-z0-9._-]{0,80}\/[a-z0-9][a-z0-9._-]{0,120}$/i,
  comfyui:/^(?:wan-2\.1-t2v-1\.3b|wan-2\.2-ti2v-5b|cogvideox-2b)$/,
});

export function isVideoProvider(id) {
  return VIDEO_PROVIDERS.some(provider => provider.id === id);
}

export function isVideoSeconds(value) {
  return Number.isInteger(value) && value >= 1 && value <= VIDEO_SECONDS_LIMIT;
}

export function validVideoModel(provider, value) {
  return typeof value === 'string' && Boolean(VIDEO_MODEL_RULES[provider]?.test(value));
}

export function findVideoModel(models, provider, id) {
  return (Array.isArray(models) ? models : []).find(model => model?.provider === provider && model?.id === id) || null;
}

// Only a model that declares its sound is offered or called.
export function hasVideoSound(model) {
  return model?.sound === 'requested' || model?.sound === 'native';
}

// Every duration the model accepts, smallest first.
export function allowedVideoDurations(model) {
  if (Array.isArray(model?.durations) && model.durations.length)
    return [...new Set(model.durations.filter(value => Number.isFinite(value) && value > 0))].sort((a, b) => a - b);
  const min = Number.isInteger(model?.minSeconds) ? model.minSeconds : 1;
  const max = Number.isInteger(model?.maxSeconds) ? model.maxSeconds : min;
  if (max < min) return [];
  return Array.from({ length:max - min + 1 }, (_, index) => min + index);
}

const roundUsd = value => Math.round(value * 10000) / 10000;

// Splits the requested total into equal clips, none shorter than the model's minimum and none
// longer than its maximum. The plan closest to the requested total wins; ties prefer fewer clips.
// A model that cannot take the requested length gets the nearest length it does take.
export function planVideoClips(totalSeconds, model) {
  const requested = Math.max(1, Math.min(VIDEO_SECONDS_LIMIT, Math.round(Number(totalSeconds) || 0)));
  const durations = allowedVideoDurations(model);
  if (!durations.length) return null;
  let best = null;
  for (let clips = 1; clips <= VIDEO_MAX_CLIPS; clips++) {
    const target = requested / clips;
    const clipSeconds = durations.find(value => value >= target) ?? durations[durations.length - 1];
    const total = clips * clipSeconds;
    const error = Math.abs(total - requested);
    if (!best || error < best.error) best = { clips, clipSeconds, totalSeconds:total, error };
  }
  const perSecond = Number.isFinite(model.usdPerSecond) ? model.usdPerSecond + (model.usdPerAudioSecond || 0) : null;
  const usdPerClip = Number.isFinite(model.usdPerVideo) ? model.usdPerVideo
    : perSecond === null ? null : best.clipSeconds * perSecond;
  if (!Number.isFinite(usdPerClip)) return null;
  return {
    requestedSeconds:requested,
    clips:best.clips,
    clipSeconds:best.clipSeconds,
    totalSeconds:best.totalSeconds,
    usdPerClip:roundUsd(usdPerClip),
    estimatedUsd:roundUsd(best.clips * usdPerClip),
    exact:best.totalSeconds === requested,
  };
}

function pollinationsPrice(item, resolution) {
  const variants = Array.isArray(item.pricing_variants) ? item.pricing_variants : [];
  const variant = variants.find(entry => typeof entry?.name === 'string'
    && entry.name.toLowerCase() === resolution);
  const label = String(item.pricing_default_label || '').toLowerCase();
  // A model with a single resolution publishes one price, with no label and no variant for it.
  const unlabeled = !variants.length && !label && Array.isArray(item.resolutions)
    && item.resolutions.length === 1 && item.resolutions[0] === resolution;
  const source = variant?.pricing || (label === resolution || unlabeled ? item.pricing : null);
  const video = Number(source?.completionVideoSeconds);
  if (!Number.isFinite(video) || video <= 0) return null;
  const audio = Number(source?.completionAudioSeconds);
  return { video, audio:Number.isFinite(audio) && audio > 0 ? audio : 0 };
}

// Keeps the text-to-video models that generate sound and publish a per-second price for 720p
// (or 768p when 720p is missing). Silent, token-billed, avatar, down and video-to-video models
// are left out, so every offered model has a cost estimate.
export function normalizePollinationsVideoModels(data) {
  if (!Array.isArray(data)) return [];
  const models = [];
  for (const item of data) {
    const id = item?.name;
    if (typeof id !== 'string' || !VIDEO_MODEL_RULES.pollinations.test(id)) continue;
    if (item.category && item.category !== 'video') continue;
    if (!Array.isArray(item.supported_endpoints) || !item.supported_endpoints.includes('/video/{prompt}')) continue;
    if (!item.input_modalities?.includes('text') || !item.output_modalities?.includes('video')) continue;
    const capabilities = Array.isArray(item.video_capabilities) ? item.video_capabilities : [];
    if (!capabilities.includes('audio_output')) continue;
    // A model that takes a reference video but cannot start from a frame only edits an existing
    // clip; the catalog still lists text among its inputs because it accepts instructions.
    if (capabilities.includes('reference_videos')
        && !capabilities.includes('start_frame') && !capabilities.includes('end_frame')) continue;
    if (item.health?.status === 'down') continue;
    if (/^heygen\//i.test(id)) continue;
    const resolutions = Array.isArray(item.resolutions) ? item.resolutions : [];
    const resolution = resolutions.includes('720p') ? '720p' : resolutions.includes('768p') ? '768p' : null;
    if (!resolution) continue;
    const price = pollinationsPrice(item, resolution);
    if (!price) continue;
    const catalogDurations = Array.isArray(item.allowed_durations)
      ? [...new Set(item.allowed_durations.filter(Number.isInteger))].sort((a, b) => a - b)
      : [];
    const durations = catalogDurations.length ? catalogDurations : POLLINATIONS_DURATIONS[id] || null;
    const minSeconds = durations ? durations[0] : Number(item.min_duration);
    const maxSeconds = durations ? durations[durations.length - 1] : Number(item.max_duration);
    if (!Number.isInteger(minSeconds) || !Number.isInteger(maxSeconds)
        || minSeconds < 1 || maxSeconds < minSeconds || maxSeconds > 120) continue;
    models.push(videoModel('pollinations', id, item.title || id, 'requested', {
      resolution, minSeconds, maxSeconds, durations,
      usdPerSecond:price.video, usdPerAudioSecond:price.audio,
    }));
  }
  return models.sort((a, b) => a.name.localeCompare(b.name));
}

export function formatVideoCost(value, lang = 'ro') {
  const rounded = Math.round(Number(value) * 1000) / 1000;
  const text = Number.isFinite(rounded) ? String(rounded) : '0';
  return lang === 'en' ? text : text.replace('.', ',');
}
