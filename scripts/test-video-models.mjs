import assert from 'node:assert/strict';
import {
  CLOUDFLARE_VIDEO_MODELS, COMFYUI_VIDEO_MODELS, DEFAULT_VIDEO_MODEL, DEFAULT_VIDEO_PROVIDER, DEFAULT_VIDEO_SECONDS,
  EDENAI_VIDEO_MODELS, MINIMAX_VIDEO_MODELS, POLLINATIONS_VIDEO_MODELS, STATIC_VIDEO_MODELS,
  VIDEO_MAX_CLIPS, VIDEO_PROVIDERS, VIDEO_SECONDS_LIMIT,
  allowedVideoDurations, findVideoModel, formatVideoCost, isVideoProvider, isVideoSeconds,
  normalizePollinationsVideoModels, planVideoClips, validVideoModel,
} from '../src/video-models.js';
import {
  DEFAULT_VIDEO_STYLE, DEFAULT_VIDEO_STYLE_PROMPTS, VIDEO_STYLES, getVideoStyle, isVideoStyle,
} from '../src/video-styles.js';
import { COMIC_STYLES } from '../src/comic-styles.js';

// The six providers the administration asks for; the two CLI providers have no text-to-video model.
assert.deepEqual(VIDEO_PROVIDERS.map(provider => provider.id),
  ['pollinations', 'minimax', 'edenai', 'cloudflare', 'comfyui', 'codex-cli', 'antigravity-cli']);
for (const provider of VIDEO_PROVIDERS) assert.equal(isVideoProvider(provider.id), true);
assert.equal(isVideoProvider('puter'), false);
assert.equal(DEFAULT_VIDEO_PROVIDER, 'pollinations');
assert.equal(DEFAULT_VIDEO_MODEL, 'kwaivgi/kling-v4.0-flash');
assert.equal(DEFAULT_VIDEO_SECONDS, 5);
assert.equal(VIDEO_SECONDS_LIMIT, 60);

for (const [value, expected] of [[1, true], [5, true], [60, true], [0, false], [61, false],
  [5.5, false], ['5', false], [null, false], [undefined, false]])
  assert.equal(isVideoSeconds(value), expected, 'video seconds ' + String(value));

// Every offered model passes its provider's rule, has a price and a usable duration range.
assert.equal(STATIC_VIDEO_MODELS.length, POLLINATIONS_VIDEO_MODELS.length + MINIMAX_VIDEO_MODELS.length
  + CLOUDFLARE_VIDEO_MODELS.length + EDENAI_VIDEO_MODELS.length + COMFYUI_VIDEO_MODELS.length);
for (const model of STATIC_VIDEO_MODELS) {
  assert.equal(validVideoModel(model.provider, model.id), true, model.id + ' passes its provider rule');
  assert.ok(model.name && model.resolution, model.id + ' has a name and a resolution');
  assert.ok(Number.isFinite(model.usdPerSecond) || Number.isFinite(model.usdPerVideo),
    model.id + ' has a published price');
  assert.ok(Number.isFinite(model.minSeconds) && model.maxSeconds >= model.minSeconds,
    model.id + ' has a usable duration range');
  assert.ok(['requested', 'native', 'separate'].includes(model.sound), model.id + ' declares how its sound is obtained');
  assert.equal(findVideoModel(STATIC_VIDEO_MODELS, model.provider, model.id), model);
}
for (const provider of ['codex-cli', 'antigravity-cli']) {
  assert.equal(STATIC_VIDEO_MODELS.some(model => model.provider === provider), false,
    provider + ' offers no text-to-video model');
  for (const id of ['codex-image-default', 'antigravity-image-default', 'gpt-6.1-terra',
    'minimax:MiniMax-H3', 'kwaivgi/kling-v4.0-flash'])
    assert.equal(validVideoModel(provider, id), false, provider + ' accepts no model, not ' + id);
}
// Pollinations publishes a live catalog, so its rule checks the shape of the id, not a fixed list.
assert.equal(validVideoModel('pollinations', 'kwaivgi/kling-v4.0-flash'), true);
assert.equal(validVideoModel('pollinations', '../etc/passwd'), false);
assert.equal(validVideoModel('minimax', 'minimax:MiniMax-H3-Image'), false);
assert.equal(validVideoModel('minimax', 'MiniMax-H3'), false);
assert.equal(validVideoModel('cloudflare', '@cf/black-forest-labs/flux-1-schnell'), false);
assert.equal(validVideoModel('edenai', 'edenai:image/generation/openai/dall-e-3'), false);
assert.equal(validVideoModel('pollinations', 17), false);
assert.equal(findVideoModel(STATIC_VIDEO_MODELS, 'cloudflare', 'vidu/q3-pro').shape, 'vidu');
assert.equal(findVideoModel(STATIC_VIDEO_MODELS, 'cloudflare', 'nope/nope'), null);
assert.equal(findVideoModel(null, 'cloudflare', 'vidu/q3-pro'), null);

// The sound of every offered model: the request asks for it where the provider's API has a switch
// for it, and the provider's own model always answers with a sound track where it has none. A
// model whose sound cannot be asked for or confirmed is not offered.
for (const item of POLLINATIONS_VIDEO_MODELS) assert.equal(item.sound, 'requested', item.id);
for (const item of MINIMAX_VIDEO_MODELS) assert.equal(item.sound, 'requested', item.id);
for (const id of ['vidu/q3-pro', 'google/veo-3.1-fast', 'black-forest-labs/flux-3-video',
  'lightricks/ltx-2-3-fast'])
  assert.equal(findVideoModel(CLOUDFLARE_VIDEO_MODELS, 'cloudflare', id).sound, 'requested', id);
assert.equal(findVideoModel(CLOUDFLARE_VIDEO_MODELS, 'cloudflare', 'xai/grok-imagine-video').sound, 'native',
  'xAI adds the sound track itself and its request takes no sound switch');
for (const id of ['minimax/h3', 'minimax/h3-highspeed', 'minimax/h3-lite', 'minimax/h3-max'])
  assert.equal(findVideoModel(CLOUDFLARE_VIDEO_MODELS, 'cloudflare', id), null,
    id + ' takes no sound switch and its page says nothing about sound, so it is not offered');
for (const item of EDENAI_VIDEO_MODELS) assert.equal(item.sound, 'native', item.id);
assert.equal(findVideoModel(STATIC_VIDEO_MODELS, 'cloudflare', 'minimax/h3'), null);

assert.deepEqual(allowedVideoDurations({ minSeconds:3, maxSeconds:6 }), [3, 4, 5, 6]);
assert.deepEqual(allowedVideoDurations({ durations:[8, 4, 4, 6] }), [4, 6, 8]);
assert.deepEqual(allowedVideoDurations({ minSeconds:5, maxSeconds:4 }), []);
assert.deepEqual(allowedVideoDurations(null), [1]);

// The plan: equal clips, none under the model's minimum, the total as close to the request as the
// model allows, and fewer clips when two plans are equally close.
const model = (provider, id) => findVideoModel(STATIC_VIDEO_MODELS, provider, id);
const kling = model('pollinations', DEFAULT_VIDEO_MODEL);
assert.deepEqual(planVideoClips(5, kling), {
  requestedSeconds:5, clips:1, clipSeconds:5, totalSeconds:5, usdPerClip:0.47, estimatedUsd:0.47, exact:true,
});
assert.deepEqual(planVideoClips(30, kling), {
  requestedSeconds:30, clips:2, clipSeconds:15, totalSeconds:30, usdPerClip:1.41, estimatedUsd:2.82, exact:true,
});
assert.deepEqual(planVideoClips(5, model('pollinations', 'google/veo-3.1-fast')), {
  requestedSeconds:5, clips:1, clipSeconds:6, totalSeconds:6, usdPerClip:0.6, estimatedUsd:0.6, exact:false,
});
assert.deepEqual(planVideoClips(5, model('pollinations', 'bytedance/seedance-2.5')), {
  requestedSeconds:5, clips:1, clipSeconds:4, totalSeconds:4, usdPerClip:0.9248, estimatedUsd:0.9248, exact:false,
});
assert.deepEqual(planVideoClips(5, model('pollinations', 'minimax/minimax-h3')), {
  requestedSeconds:5, clips:1, clipSeconds:5, totalSeconds:5, usdPerClip:0.3, estimatedUsd:0.3, exact:true,
});
assert.deepEqual(planVideoClips(60, model('cloudflare', 'black-forest-labs/flux-3-video')), {
  requestedSeconds:60, clips:3, clipSeconds:20, totalSeconds:60, usdPerClip:0.15, estimatedUsd:0.45, exact:true,
});
assert.deepEqual(planVideoClips(10, model('cloudflare', 'lightricks/ltx-2-3-fast')), {
  requestedSeconds:10, clips:1, clipSeconds:10, totalSeconds:10, usdPerClip:0.3, estimatedUsd:0.3, exact:true,
});
assert.deepEqual(planVideoClips(1, model('pollinations', 'alibaba/wan-2.6')), {
  requestedSeconds:1, clips:1, clipSeconds:5, totalSeconds:5, usdPerClip:0.5, estimatedUsd:0.5, exact:false,
});
// LTX 2.5 takes only even durations, so nine seconds become ten instead of an odd length.
assert.deepEqual(planVideoClips(9, model('pollinations', 'lightricks/ltx-2.5-fast')), {
  requestedSeconds:9, clips:1, clipSeconds:10, totalSeconds:10, usdPerClip:0.3, estimatedUsd:0.3, exact:false,
});
assert.equal(planVideoClips(0, kling).requestedSeconds, 1);
assert.equal(planVideoClips(61, kling).requestedSeconds, 60);
assert.equal(planVideoClips('x', kling).requestedSeconds, 1);
assert.equal(planVideoClips(5, { ...kling, usdPerSecond:null }), null, 'a model without a price has no plan');
assert.equal(planVideoClips(5, { minSeconds:5, maxSeconds:4, usdPerSecond:1 }), null);
assert.equal(planVideoClips(5, model('comfyui', 'wan-2.1-t2v-1.3b')).clipSeconds, 81 / 16);
assert.equal(planVideoClips(5, model('comfyui', 'wan-2.2-ti2v-5b')).clipSeconds, 121 / 24);

for (const item of STATIC_VIDEO_MODELS) {
  const durations = allowedVideoDurations(item);
  for (let total = 1; total <= VIDEO_SECONDS_LIMIT; total++) {
    const plan = planVideoClips(total, item);
    const label = item.id + ' at ' + total + ' s';
    assert.ok(plan, label + ' has a plan');
    assert.ok(plan.clips >= 1 && plan.clips <= VIDEO_MAX_CLIPS, label + ' keeps the clip count in range');
    assert.ok(durations.includes(plan.clipSeconds), label + ' uses a duration the model accepts');
    assert.ok(plan.clipSeconds >= item.minSeconds, label + ' never goes under the minimum');
    assert.equal(plan.totalSeconds, plan.clips * plan.clipSeconds, label + ' adds up');
    assert.equal(plan.exact, plan.totalSeconds === total, label + ' says whether it is exact');
    assert.equal(plan.requestedSeconds, total, label + ' remembers the request');
  }
}

// The live Pollinations catalog keeps only text-to-video models that generate sound and publish a
// per-second price at 720p (or 768p). The base entry has the shape of the default model: a single
// resolution and a single price with no label and no variants.
const entry = (over = {}) => ({
  name:'acme/video-1', title:'Acme Video', category:'video',
  supported_endpoints:['/video/{prompt}'],
  input_modalities:['text'], output_modalities:['video'],
  video_capabilities:['audio_output'],
  resolutions:['720p'],
  min_duration:3, max_duration:15,
  health:{ status:'up' },
  pricing:{ currency:'pollen', completionVideoSeconds:'0.1' },
  ...over,
});
assert.deepEqual(normalizePollinationsVideoModels([entry()]), [{
  provider:'pollinations', id:'acme/video-1', name:'Acme Video', resolution:'720p',
  minSeconds:3, maxSeconds:15, durations:null,
  usdPerSecond:0.1, usdPerAudioSecond:0, usdPerVideo:null, sound:'requested',
}]);
assert.deepEqual(normalizePollinationsVideoModels([entry({ resolutions:['768p'], pricing:{ completionVideoSeconds:'0.2' } })])[0],
  { ...model('pollinations', 'kwaivgi/kling-v4.0-flash'), id:'acme/video-1', name:'Acme Video', resolution:'768p',
    minSeconds:3, maxSeconds:15, durations:null, usdPerSecond:0.2 });
const several = { resolutions:['480p', '720p', '1080p'] };
assert.deepEqual(normalizePollinationsVideoModels([entry({
  ...several, pricing:{ completionVideoSeconds:'0.07' }, pricing_default_label:'720p',
  pricing_variants:[{ name:'1080p', pricing:{ completionVideoSeconds:'0.12' } }],
})])[0].usdPerSecond, 0.07, 'the default price applies when its label names the resolution');
const withVariant = entry({
  ...several, pricing:{ completionVideoSeconds:'9' }, pricing_default_label:'1080p',
  pricing_variants:[{ name:'720p', pricing:{ completionVideoSeconds:'0.12', completionAudioSeconds:'0.02' } }],
});
assert.deepEqual(normalizePollinationsVideoModels([withVariant])[0].usdPerSecond, 0.12,
  'a variant for the resolution wins over the default price');
assert.deepEqual(normalizePollinationsVideoModels([withVariant])[0].usdPerAudioSecond, 0.02);
const veo = normalizePollinationsVideoModels([entry({ name:'google/veo-3.1-fast', min_duration:1, max_duration:120 })])[0];
assert.deepEqual([veo.durations, veo.minSeconds, veo.maxSeconds], [[4, 6, 8], 4, 8],
  'documented fixed durations win over the catalog range');
assert.deepEqual(normalizePollinationsVideoModels([entry({ allowed_durations:[8, 6, 6] })])[0].durations, [6, 8],
  'a list of allowed durations in the catalog wins over both');
assert.equal(normalizePollinationsVideoModels([entry({ allowed_durations:'x' })])[0].durations, null);
assert.equal(normalizePollinationsVideoModels([entry({
  video_capabilities:['start_frame', 'reference_videos', 'audio_output'],
})]).length, 1, 'a model that can also start from a frame is kept');
assert.deepEqual(normalizePollinationsVideoModels([
  entry({ name:'zeta/video', title:'Zeta' }), entry({ name:'alpha/video', title:'Alpha' }),
]).map(item => item.id), ['alpha/video', 'zeta/video']);
for (const [label, over] of [
  ['a silent model', { video_capabilities:[] }],
  ['a model that is down', { health:{ status:'down' } }],
  ['an avatar model', { name:'heygen/avatar-1' }],
  ['a token-billed model', { pricing:{ currency:'pollen', completionTextTokens:'0.001' } }],
  ['a model without 720p or 768p', { resolutions:['1080p'] }],
  ['a model without the video endpoint', { supported_endpoints:['/image/{prompt}'] }],
  ['a video-to-video model', { input_modalities:['video'] }],
  ['a model that only edits an existing clip', { video_capabilities:['reference_images', 'reference_videos', 'audio_output'] }],
  ['a model with several resolutions and one unlabeled price', several],
  ['a model whose only price is for another resolution', { ...several, pricing_default_label:'480p' }],
  ['a model whose variant has no published price', { ...several, pricing_default_label:'480p',
    pricing_variants:[{ name:'720p', pricing:{ currency:'pollen' } }] }],
  ['an image model', { category:'image' }],
  ['a model without durations', { max_duration:0 }],
  ['a model whose range is inverted', { min_duration:9, max_duration:3 }],
  ['an id that is not a model id', { name:'../etc/passwd' }],
]) assert.deepEqual(normalizePollinationsVideoModels([entry(over)]), [], label + ' is left out');
assert.deepEqual(normalizePollinationsVideoModels(null), []);
assert.deepEqual(normalizePollinationsVideoModels({ models:[] }), []);

assert.equal(formatVideoCost(0.47), '0,47');
assert.equal(formatVideoCost(0.47, 'en'), '0.47');
assert.equal(formatVideoCost(0.9248), '0,925');
assert.equal(formatVideoCost(2), '2');
assert.equal(formatVideoCost(NaN), '0');

// The generation page offers the same styles as the comic artwork.
assert.deepEqual(VIDEO_STYLES.map(style => style.id), COMIC_STYLES.map(style => style.id));
for (const style of VIDEO_STYLES)
  for (const key of ['ro', 'en', 'descriptionRo', 'descriptionEn', 'videoPrompt'])
    assert.ok(style[key]?.trim(), style.id + ' has ' + key);
assert.deepEqual(Object.keys(DEFAULT_VIDEO_STYLE_PROMPTS).sort(), VIDEO_STYLES.map(style => style.id).sort());
assert.equal(isVideoStyle('pixel'), true);
assert.equal(isVideoStyle('minecraft'), true);
assert.equal(isVideoStyle('not-a-style'), false);
assert.equal(getVideoStyle('pixel').id, 'pixel');
assert.equal(getVideoStyle('not-a-style').id, DEFAULT_VIDEO_STYLE);

console.log('Video models: providers, rules, clip plans, cost estimates and styles passed.');
