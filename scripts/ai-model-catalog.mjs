import {
  CLOUDFLARE_TEXT_MODELS, IMAGE_MODELS, MINIMAX_TEXT_MODELS, OPENCODE_GO_TEXT_MODELS, TEXT_MODELS,
  TRANSCRIPTION_MODELS, POLLINATIONS_TEXT_MODELS, DEEPSEEK_TEXT_MODELS, GLM_TEXT_MODELS,
} from '../src/ai-models.js';
import { fetchCliTextModels } from './cli-model-catalog.mjs';
import { FLUX_SCHNELL_MODEL, Z_IMAGE_MODEL, FLUXDEV_MODEL, hasComfyUIFluxSchnell, hasComfyUIZImage, hasComfyUIFluxDev } from './comfyui-image.mjs';
import {
  CLOUDFLARE_VIDEO_MODELS, COMFYUI_VIDEO_MODELS, EDENAI_VIDEO_MODELS, MINIMAX_VIDEO_MODELS, POLLINATIONS_VIDEO_MODELS,
  normalizePollinationsVideoModels,
} from '../src/video-models.js';
import { inspectComfyUIVideo } from './comfyui-video.mjs';

const NVIDIA_MODELS_URL = 'https://integrate.api.nvidia.com/v1/models';
const CLOUDFLARE_MODELS_URL = 'https://api.cloudflare.com/client/v4/accounts';
const EDENAI_MODELS_URL = 'https://api.edenai.run/v3/images/models?view=models';
const EDENAI_UNIVERSAL_IMAGE_MODELS_URL = 'https://api.edenai.run/v3/info/image/generation';
const EDENAI_TRANSCRIPTION_MODELS_URL = 'https://api.edenai.run/v3/audio/transcriptions/models?view=models';
const POLLINATIONS_MODELS_URL = 'https://gen.pollinations.ai/image/models';
const POLLINATIONS_TEXT_MODELS_URL = 'https://gen.pollinations.ai/v1/models';
const POLLINATIONS_VIDEO_MODELS_URL = 'https://gen.pollinations.ai/video/models';
const MINIMAX_MODELS_URL = 'https://api.minimax.io/v1/models';
const DEEPSEEK_MODELS_URL = 'https://api.deepseek.com/models';
const OPENCODE_GO_MODELS_URL = 'https://opencode.ai/inference/go/v1/models';
const EDENAI_TEXT_MODELS_URL = 'https://api.edenai.run/v3/models?view=endpoints&input_modalities=text&output_modalities=text&max_input_price=0&max_output_price=0';
const NON_CHAT_MODEL = /(?:gliner|embed|nemoguard|safety-guard|content-safety|synthetic-video-detector|nvclip|pplx-decider)/i;
const validNvidiaId = value => typeof value === 'string'
  && /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i.test(value);
const validCloudflareId = value => typeof value === 'string'
  && /^@cf\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i.test(value);
const validPollinationsTextId = value => typeof value === 'string'
  && /^[a-z0-9][a-z0-9.:/_-]{1,200}$/i.test(value);
const validDeepSeekTextId = value => typeof value === 'string'
  && /^[a-z0-9][a-z0-9._-]{0,120}$/i.test(value);
const validOpenCodeGoTextId = value => typeof value === 'string'
  && /^[a-z0-9][a-z0-9._:/-]{0,200}$/i.test(value);
const NON_TEXT_MODEL = /(?:embed|image|video|audio|speech|transcri|moderation|rerank|guard|safety)/i;

function modelName(id) {
  const found = TEXT_MODELS.find(model => model.id === id);
  return found?.name || id;
}

function normalizeNvidiaModels(data) {
  if (!Array.isArray(data)) return [];
  return data.flatMap(model => {
    const id = model?.id;
    if (!validNvidiaId(id) || NON_CHAT_MODEL.test(id) || /^(?:moonshotai\/|z-ai\/)/i.test(id)) return [];
    if (Array.isArray(model.supported_endpoints)
        && !model.supported_endpoints.includes('/v1/chat/completions')) return [];
    return [{ id, provider:'nvidia', name:`NVIDIA · ${modelName(id)}` }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function normalizeCloudflareModels(data) {
  if (!Array.isArray(data)) return [];
  return data.flatMap(model => {
    const id = model?.name;
    if (!validCloudflareId(id) || model?.task?.name !== 'Text-to-Image' || model?.deprecated === true) return [];
    const fallback = IMAGE_MODELS.find(item => item.id === id);
    const display = modelName(id) === id ? fallback?.name || id : modelName(id);
    const name = display.startsWith('Cloudflare ·') ? display.slice('Cloudflare · '.length) : display;
    return [{ id, provider:'cloudflare', name:`Cloudflare · ${name}` }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function normalizeCloudflareTextModels(data) {
  if (!Array.isArray(data)) return [];
  return data.flatMap(model => {
    const id = model?.name;
    if (!validCloudflareId(id) || model?.task?.name !== 'Text Generation' || model?.deprecated === true)
      return [];
    return [{ id, provider:'cloudflare', name:`Cloudflare · ${id}` }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function normalizeEdenAITextModels(data) {
  if (!Array.isArray(data?.data)) return [];
  const providerNames = {
    ovhcloud:'OVHcloud', together_ai:'Together AI', cloudflare:'Cloudflare',
    google:'Google', cohere:'Cohere',
  };
  return data.data.flatMap(model => {
    const id = model?.id;
    const match = typeof id === 'string'
      ? id.match(/^([a-z0-9][a-z0-9._-]{0,80})\/([a-z0-9@][a-z0-9@._:/-]{0,250})$/i)
      : null;
    const capabilities = model?.capabilities;
    if (!match || model?.retirement_date && Date.parse(model.retirement_date) <= Date.now()
        || model?.pricing?.input_cost_per_token !== 0
        || model?.pricing?.output_cost_per_token !== 0
        || !capabilities?.input_modalities?.includes('text')
        || !capabilities?.output_modalities?.includes('text'))
      return [];
    const provider = match[1];
    const providerName = providerNames[provider.toLowerCase()]
      || provider.replace(/[_-]+/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
    const name = model.model_name || match[2];
    return [{
      id:`edenai:${id}`, provider:'edenai', name:`${providerName} · ${name}`, isFree:true,
    }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function normalizeEdenAIModels(data) {
  if (!Array.isArray(data)) return [];
  const models = new Map();
  for (const model of data) {
    if (model?.mode !== 'image_generation' || !Array.isArray(model.endpoints)) continue;
    if (model.retirement_date && Date.parse(model.retirement_date) <= Date.now()) continue;
    for (const endpoint of model.endpoints) {
      const id = endpoint?.id;
      if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9._/-]{1,250}$/i.test(id)) continue;
      const provider = endpoint.owned_by || id.split('/')[0];
      const label = `EdenAI · ${provider} / ${endpoint.model_name || id.split('/').slice(1).join('/')}`;
      models.set(id, { id:`edenai:image/generation/${id}`, provider:'edenai',
        name:label.replace(/^EdenAI · /, '') });
    }
  }
  return [...models.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function normalizeEdenAIUniversalImageModels(data) {
  if (!Array.isArray(data?.models)) return [];
  return data.models.flatMap(model => {
    const id = model?.model;
    if (typeof id !== 'string' || !/^image\/generation\/[a-z0-9][a-z0-9 ._/-]{1,250}$/i.test(id))
      return [];
    const [, , provider, ...modelNameParts] = id.split('/');
    if (!provider || !modelNameParts.length) return [];
    const providerName = {
      ovhcloud:'OVHcloud', stabilityai:'Stability AI', openai:'OpenAI',
      google:'Google', minimax:'MiniMax', replicate:'Replicate',
    }[provider.toLowerCase()] || provider[0].toUpperCase() + provider.slice(1);
    const modelName = modelNameParts.join(' ').replace(/[-_]+/g, ' ')
      .replace(/\b\w/g, char => char.toUpperCase())
      .replace(/\bXl\b/g, 'XL').replace(/\bSd\b/g, 'SD').replace(/\bGpt\b/g, 'GPT')
      .replace(/\bV(\d)/g, 'V$1');
    const free = model?.pricing?.price === 0 || model?.pricing?.price_unit_type === 'free';
    return [{
      id:`edenai-universal:${id}`, provider:'edenai',
      name:`${providerName} · ${modelName}`, ...(free ? { isFree:true } : {}),
    }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function normalizePollinationsModels(data) {
  if (!Array.isArray(data)) return [];
  return data.flatMap(model => {
    const id = model?.name;
    if (model?.category !== 'image' || typeof id !== 'string'
        || !/^[a-z0-9][a-z0-9._:/-]{1,200}$/i.test(id)
        || !model.input_modalities?.includes('text') || !model.output_modalities?.includes('image')
        || !model.supported_endpoints?.includes('/image/{prompt}')) return [];
    return [{
      id:`pollinations:${id}`, provider:'pollinations', name:model.title || id,
      ...(typeof model.paid_only === 'boolean' ? { paidOnly:model.paid_only } : {}),
      ...(typeof model.flat_rate === 'boolean' ? { flatRate:model.flat_rate } : {}),
      ...(/^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(model.pricing?.completionImageTokens)
        && Number.isFinite(Number(model.pricing.completionImageTokens))
        ? { pricePerImage:Number(model.pricing.completionImageTokens) } : {}),
    }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}

async function getJson(request, url, options = {}) {
  const response = await request(url, { signal:AbortSignal.timeout(12000), ...options });
  if (!response.ok) throw new Error(`Model catalog HTTP ${response.status}`);
  return response.json();
}

export async function fetchNvidiaTextModels({ request = fetch } = {}) {
  try {
    const response = await getJson(request, NVIDIA_MODELS_URL, { headers:{ accept:'application/json' } });
    const models = normalizeNvidiaModels(response.data);
    return models.length ? models : [...TEXT_MODELS];
  } catch {
    return [...TEXT_MODELS];
  }
}

export async function fetchCloudflareImageModels({
  accountId, apiToken, request = fetch,
} = {}) {
  if (!accountId || !apiToken) return IMAGE_MODELS.filter(model => model.provider === 'cloudflare');
  try {
    const allModels = [];
    for (let page = 1; page <= 5; page++) {
      const url = new URL(`${CLOUDFLARE_MODELS_URL}/${encodeURIComponent(accountId)}/ai/models/search`);
      url.search = new URLSearchParams({
        task:'Text-to-Image', per_page:'100', page:String(page),
      });
      const data = await getJson(request, url.toString(), {
        headers:{ authorization:`Bearer ${apiToken}`, accept:'application/json' },
      });
      if (!data.success || !Array.isArray(data.result)) throw new Error('Invalid Cloudflare model catalog');
      allModels.push(...data.result);
      if (data.result.length < 100
          || (Number.isInteger(data.result_info?.total_pages) && page >= data.result_info.total_pages)) break;
    }
    const models = normalizeCloudflareModels(allModels);
    return models.length ? models : IMAGE_MODELS.filter(model => model.provider === 'cloudflare');
  } catch {
    return IMAGE_MODELS.filter(model => model.provider === 'cloudflare');
  }
}

export async function fetchCloudflareTextModels({
  accountId, apiToken, request = fetch,
} = {}) {
  if (!accountId || !apiToken) return [...CLOUDFLARE_TEXT_MODELS];
  try {
    const allModels = [];
    for (let page = 1; page <= 5; page++) {
      const url = new URL(`${CLOUDFLARE_MODELS_URL}/${encodeURIComponent(accountId)}/ai/models/search`);
      url.search = new URLSearchParams({ task:'Text Generation', per_page:'100', page:String(page) });
      const data = await getJson(request, url.toString(), {
        headers:{ authorization:`Bearer ${apiToken}`, accept:'application/json' },
      });
      if (!data.success || !Array.isArray(data.result)) throw new Error('Invalid Cloudflare model catalog');
      allModels.push(...data.result);
      if (data.result.length < 100
          || (Number.isInteger(data.result_info?.total_pages) && page >= data.result_info.total_pages)) break;
    }
    const models = normalizeCloudflareTextModels(allModels);
    return models.length ? models : [...CLOUDFLARE_TEXT_MODELS];
  } catch {
    return [...CLOUDFLARE_TEXT_MODELS];
  }
}

export async function fetchEdenAITextModels({ request = fetch } = {}) {
  try {
    const data = await getJson(request, EDENAI_TEXT_MODELS_URL, {
      headers:{ accept:'application/json' },
    });
    return normalizeEdenAITextModels(data);
  } catch {
    // Do not show guessed/free fallback models when pricing discovery is unavailable.
    return [];
  }
}

export async function fetchCloudflareTranscriptionModels({
  accountId, apiToken, request = fetch,
} = {}) {
  const fallback = TRANSCRIPTION_MODELS.filter(model => model.provider === 'cloudflare');
  if (!accountId || !apiToken) return fallback;
  try {
    const url = new URL(`${CLOUDFLARE_MODELS_URL}/${encodeURIComponent(accountId)}/ai/models/search`);
    url.search = new URLSearchParams({ task:'Automatic Speech Recognition', per_page:'100' });
    const data = await getJson(request, url.toString(), {
      headers:{ authorization:`Bearer ${apiToken}`, accept:'application/json' },
    });
    if (!data.success || !Array.isArray(data.result)) throw new Error('Invalid Cloudflare transcription catalog');
    const models = data.result.flatMap(model => {
      const id = model?.name || model?.id;
      if (typeof id !== 'string' || !/^@cf\/[a-z0-9][a-z0-9._/-]*$/i.test(id)) return [];
      return [{ id, provider:'cloudflare', name:id }];
    });
    return models.length ? models : fallback;
  } catch {
    return fallback;
  }
}

function normalizeOpenAIModelList(data, provider, fallbacks) {
  const rows = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data
    : Array.isArray(data?.models) ? data.models : [];
  const models = rows.flatMap(row => {
    const id = typeof row === 'string' ? row : row?.id || row?.name;
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9._-]{0,120}$/i.test(id)) return [];
    return [{ id, provider, name:id }];
  });
  return models.length ? models.sort((a, b) => a.name.localeCompare(b.name)) : [...fallbacks];
}

async function fetchOpenAIModelList({ url, apiKey, provider, fallbacks, request = fetch }) {
  if (!apiKey) return [...fallbacks];
  try {
    const data = await getJson(request, url, {
      headers:{ authorization:`Bearer ${apiKey}`, accept:'application/json' },
    });
    return normalizeOpenAIModelList(data, provider, fallbacks);
  } catch {
    return [...fallbacks];
  }
}

export async function fetchMiniMaxTextModels({ apiKey, request = fetch } = {}) {
  return fetchOpenAIModelList({
    url:MINIMAX_MODELS_URL, apiKey, provider:'minimax-coding-plan',
    fallbacks:MINIMAX_TEXT_MODELS, request,
  });
}

export async function fetchEdenAIImageModels({ request = fetch } = {}) {
  try {
    const response = await getJson(request, EDENAI_MODELS_URL, { headers:{ accept:'application/json' } });
    const models = normalizeEdenAIModels(response.data);
    return models.length ? models : IMAGE_MODELS.filter(model => model.id.startsWith('edenai:'));
  } catch {
    return IMAGE_MODELS.filter(model => model.id.startsWith('edenai:'));
  }
}

export async function fetchEdenAIUniversalImageModels({ request = fetch } = {}) {
  const fallback = IMAGE_MODELS.filter(model => model.id.startsWith('edenai-universal:'));
  try {
    const data = await getJson(request, EDENAI_UNIVERSAL_IMAGE_MODELS_URL, {
      headers:{ accept:'application/json' },
    });
    const models = normalizeEdenAIUniversalImageModels(data);
    return models.length ? models : fallback;
  } catch {
    return fallback;
  }
}

export async function fetchEdenAITranscriptionModels({ apiKey, request = fetch } = {}) {
  const fallback = TRANSCRIPTION_MODELS.filter(model => model.provider === 'edenai');
  if (!apiKey) return fallback;
  try {
    const data = await getJson(request, EDENAI_TRANSCRIPTION_MODELS_URL, {
      headers:{ authorization:`Bearer ${apiKey}`, accept:'application/json' },
    });
    const rows = Array.isArray(data?.data) ? data.data : [];
    const models = rows.flatMap(row => {
      const id = typeof row?.id === 'string' ? row.id : '';
      if (!/^[a-z0-9][a-z0-9._/-]{0,150}$/i.test(id)) return [];
      return [{ id:`edenai:${id}`, provider:'edenai', name:row.name || id }];
    });
    return models.length ? models : fallback;
  } catch {
    return fallback;
  }
}

export async function fetchPollinationsTranscriptionModels({ apiKey, request = fetch } = {}) {
  const fallback = TRANSCRIPTION_MODELS.filter(model => model.provider === 'pollinations');
  try {
    const data = await getJson(request, 'https://gen.pollinations.ai/audio/models', {
      headers:{
        accept:'application/json',
        ...(apiKey ? { authorization:`Bearer ${apiKey}` } : {}),
      },
    });
    const rows = Array.isArray(data) ? data : Array.isArray(data?.models) ? data.models : [];
    const models = rows.flatMap(row => {
      const id = row?.id || row?.name;
      const endpoints = row?.supported_endpoints || row?.endpoints || [];
      if (typeof id !== 'string' || !Array.isArray(endpoints)
          || !endpoints.some(endpoint => String(endpoint).includes('/v1/audio/transcriptions'))) return [];
      if (!/^[a-z0-9][a-z0-9._:/-]{1,200}$/i.test(id)) return [];
      return [{ id:`pollinations:${id}`, provider:'pollinations', name:row.title || row.name || id }];
    });
    return models.length ? models : fallback;
  } catch {
    return fallback;
  }
}

export async function fetchPollinationsImageModels({ request = fetch } = {}) {
  try {
    const data = await getJson(request, POLLINATIONS_MODELS_URL, { headers:{ accept:'application/json' } });
    const models = normalizePollinationsModels(data);
    return models.length ? models : IMAGE_MODELS.filter(model => model.id.startsWith('pollinations:'));
  } catch {
    return IMAGE_MODELS.filter(model => model.id.startsWith('pollinations:'));
  }
}

// Pollinations text models come from the official catalog; keep every entry that
// genuinely serves chat completions, excluding ones the provider reports as down.
function normalizePollinationsTextModels(data) {
  if (!Array.isArray(data?.data)) return [];
  return data.data.flatMap(model => {
    const id = model?.id;
    if (!validPollinationsTextId(id) || model?.category !== 'text'
        || !model.output_modalities?.includes('text')
        || !model.supported_endpoints?.includes('/v1/chat/completions')
        || model.health?.status === 'down')
      return [];
    return [{ id, provider:'pollinations', name:model.title || id }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export async function fetchPollinationsTextModels({ request = fetch } = {}) {
  try {
    const data = await getJson(request, POLLINATIONS_TEXT_MODELS_URL, { headers:{ accept:'application/json' } });
    const models = normalizePollinationsTextModels(data);
    return models.length ? models : [...POLLINATIONS_TEXT_MODELS];
  } catch {
    return [...POLLINATIONS_TEXT_MODELS];
  }
}

function normalizeDeepSeekTextModels(data) {
  if (!Array.isArray(data?.data)) return [];
  return data.data.flatMap(model => {
    const id = model?.id;
    if (!validDeepSeekTextId(id)) return [];
    return [{ id, provider:'deepseek', name:`DeepSeek · ${id}` }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export async function fetchDeepSeekTextModels({ deepseekApiKey, request = fetch } = {}) {
  if (!deepseekApiKey) return [...DEEPSEEK_TEXT_MODELS];
  try {
    const data = await getJson(request, DEEPSEEK_MODELS_URL, {
      headers:{ accept:'application/json', authorization:`Bearer ${deepseekApiKey}` },
    });
    const models = normalizeDeepSeekTextModels(data);
    return models.length ? models : [...DEEPSEEK_TEXT_MODELS];
  } catch {
    return [...DEEPSEEK_TEXT_MODELS];
  }
}

// OpenCode Go publishes an OpenAI-style model list. Entries that carry type or modality
// metadata are kept only when they can serve text chat; the rest stay available.
function normalizeOpenCodeGoTextModels(data) {
  const rows = Array.isArray(data) ? data : Array.isArray(data?.data) ? data.data : [];
  const models = new Map();
  for (const row of rows) {
    const id = typeof row === 'string' ? row : row?.id;
    if (!validOpenCodeGoTextId(id)) continue;
    if (row && typeof row === 'object') {
      const type = row.type || row.category || row.mode;
      if (typeof type === 'string' && NON_TEXT_MODEL.test(type)) continue;
      if (Array.isArray(row.output_modalities) && !row.output_modalities.includes('text')) continue;
      if (Array.isArray(row.input_modalities) && !row.input_modalities.includes('text')) continue;
      if (Array.isArray(row.capabilities?.output_modalities)
          && !row.capabilities.output_modalities.includes('text')) continue;
    }
    models.set(id, { id, provider:'opencode-go', name:id });
  }
  return [...models.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export async function fetchOpenCodeGoTextModels({ opencodeApiKey, request = fetch } = {}) {
  if (!opencodeApiKey) return [...OPENCODE_GO_TEXT_MODELS];
  try {
    const data = await getJson(request, OPENCODE_GO_MODELS_URL, {
      headers:{ accept:'application/json', authorization:`Bearer ${opencodeApiKey}` },
    });
    return normalizeOpenCodeGoTextModels(data);
  } catch {
    return [...OPENCODE_GO_TEXT_MODELS];
  }
}

// The video catalog is public and carries each model's durations, resolutions and price, so the
// story video can show a cost estimate before anything is generated. The address can be pointed
// at another source for isolated tests.
export async function fetchPollinationsVideoModels({ request = fetch, url } = {}) {
  const target = url || process.env.POLLINATIONS_VIDEO_MODELS_URL || POLLINATIONS_VIDEO_MODELS_URL;
  try {
    const data = await getJson(request, target, { headers:{ accept:'application/json' } });
    const models = normalizePollinationsVideoModels(data);
    return models.length ? models : [...POLLINATIONS_VIDEO_MODELS];
  } catch {
    return [...POLLINATIONS_VIDEO_MODELS];
  }
}

export async function fetchVideoModelCatalog({ request = fetch, url, includeLocal = true, includeSoundtrack = true } = {}) {
  const [pollinations, comfyui, soundtrack] = await Promise.all([
    fetchPollinationsVideoModels({ request, url }),
    includeLocal ? fetchComfyUIVideoModelChoices({ request }) : [],
    includeSoundtrack ? fetchSoundtrackModels({ request }) : [],
  ]);
  return {
    video:[...pollinations, ...MINIMAX_VIDEO_MODELS, ...CLOUDFLARE_VIDEO_MODELS, ...EDENAI_VIDEO_MODELS, ...comfyui],
    soundtrack,
  };
}

export async function fetchSoundtrackModels({ request = fetch } = {}) {
  try {
    const data = await getJson(request, 'https://gen.pollinations.ai/audio/models?reliability=all',
      { headers:{ accept:'application/json' } });
    if (!Array.isArray(data)) return [];
    return data.filter(item => typeof item?.name === 'string'
      && /^[a-z0-9][a-z0-9._:/-]{1,200}$/i.test(item.name)
      && item.input_modalities?.includes('text') && item.output_modalities?.includes('audio')
      && item.supported_endpoints?.includes('/audio/{text}'))
      .map(item => {
        const prices = item.pricing || {};
        const perSecond = prices.completionAudioSeconds;
        const extras = Object.entries(prices).filter(([key, value]) =>
          !['currency', 'completionAudioSeconds', 'promptAudioSeconds'].includes(key) && Number(value) !== 0);
        const simplePrice = typeof perSecond === 'string' && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(perSecond)
          && Number(perSecond) > 0 && !extras.length && !item.pricing_variants?.length;
        return {
          id:item.name, name:item.title || item.name, provider:'pollinations',
          description:item.description || '', available:item.health?.status !== 'down',
          minSeconds:item.min_duration, maxSeconds:item.max_duration, durations:item.allowed_durations,
          usdPerSecond:simplePrice ? Number(perSecond) : null,
        };
      });
  } catch {
    return [];
  }
}

export async function fetchComfyUIVideoModelChoices({
  request = fetch, comfyUrl = process.env.COMFYUI_URL || 'http://127.0.0.1:8188',
} = {}) {
  const nodes = new Map();
  const getNodeInfo = node => {
    if (!nodes.has(node)) nodes.set(node, getJson(request,
      `${comfyUrl.replace(/\/+$/, '')}/object_info/${encodeURIComponent(node)}`)
      .then(data => data?.[node]).catch(() => undefined));
    return nodes.get(node);
  };
  return Promise.all(COMFYUI_VIDEO_MODELS.map(async model => ({
    ...model, ...(await inspectComfyUIVideo(model.id, getNodeInfo)),
  })));
}

const COMFYUI_FLUX_ID = `comfyui:${FLUX_SCHNELL_MODEL}`;

export async function fetchComfyUISamplerOptions({
  comfyUrl = process.env.COMFYUI_URL || 'http://127.0.0.1:8188', request = fetch,
} = {}) {
  try {
    const data = await getJson(request, `${comfyUrl.replace(/\/+$/, '')}/object_info/KSampler`);
    const inputs = data?.KSampler?.input?.required;
    const samplers = inputs?.sampler_name?.[0];
    const schedulers = inputs?.scheduler?.[0];
    if ([samplers, schedulers].every(options => Array.isArray(options)
        && options.every(option => typeof option === 'string'))) return { samplers, schedulers };
  } catch {
    // The local service may not be running.
  }
  return { samplers:[], schedulers:[] };
}

export async function fetchComfyUIImageModels({
  comfyUrl = process.env.COMFYUI_URL || 'http://127.0.0.1:8188', request = fetch,
} = {}) {
  const getNodeInfo = async node => {
    try {
      const data = await getJson(request, `${comfyUrl.replace(/\/+$/, '')}/object_info/${node}`);
      return data?.[node];
    } catch {
      return undefined;
    }
  };
  const [checkpointInfo, fluxAvailable, zImageAvailable, fluxDevAvailable] = await Promise.all([
    getNodeInfo('CheckpointLoaderSimple'),
    hasComfyUIFluxSchnell(getNodeInfo),
    hasComfyUIZImage(getNodeInfo),
    hasComfyUIFluxDev(getNodeInfo),
  ]);
  const files = checkpointInfo?.input?.required?.ckpt_name?.[0];
  const models = Array.isArray(files)
    ? files.filter(file => typeof file === 'string' && file.length).map(file => ({
      id:`comfyui:${file}`, provider:'comfyui', name:file.replace(/\.safetensors$/i, ''),
    })) : [];
  if (fluxAvailable) models.push({ id:COMFYUI_FLUX_ID, provider:'comfyui', name:'FLUX.1 Schnell (GGUF)' });
  if (zImageAvailable) models.push({ id:`comfyui:${Z_IMAGE_MODEL}`, provider:'comfyui', name:'Z-Image Turbo (GGUF)' });
  if (fluxDevAvailable) models.push({ id:`comfyui:${FLUXDEV_MODEL}`, provider:'comfyui', name:'FLUX.1 Dev (GGUF)' });
  return models;
}

export async function fetchComfyUIImageModelChoices(options) {
  const models = await fetchComfyUIImageModels(options);
  return models.some(model => model.id !== COMFYUI_FLUX_ID)
    ? models : [...IMAGE_MODELS.filter(model => model.provider === 'comfyui'), ...models];
}

export async function fetchAIModelCatalog({
  accountId, cloudflareToken, minimaxApiKey, edenApiKey, pollinationsApiKey, deepseekApiKey, opencodeApiKey,
  request = fetch, includeComfyUI = true,
} = {}) {
  const [nvidiaText, cloudflareText, edenaiText, cloudflareImage, edenai, edenaiUniversal, pollinations,
    minimaxText, cloudflareTranscription, edenaiTranscription, pollinationsTranscription, cliText,
    pollinationsText, deepseekText, opencodeGoText, comfyui] = await Promise.all([
    fetchNvidiaTextModels({ request }),
    fetchCloudflareTextModels({ accountId, apiToken:cloudflareToken, request }),
    fetchEdenAITextModels({ request }),
    fetchCloudflareImageModels({ accountId, apiToken:cloudflareToken, request }),
    fetchEdenAIImageModels({ request }),
    fetchEdenAIUniversalImageModels({ request }),
    fetchPollinationsImageModels({ request }),
    fetchMiniMaxTextModels({ apiKey:minimaxApiKey, request }),
    fetchCloudflareTranscriptionModels({ accountId, apiToken:cloudflareToken, request }),
    fetchEdenAITranscriptionModels({ apiKey:edenApiKey, request }),
    fetchPollinationsTranscriptionModels({ apiKey:pollinationsApiKey, request }),
    fetchCliTextModels(),
    fetchPollinationsTextModels({ request }),
    fetchDeepSeekTextModels({ deepseekApiKey, request }),
    fetchOpenCodeGoTextModels({ opencodeApiKey, request }),
    includeComfyUI ? fetchComfyUIImageModelChoices({ request }) : [],
  ]);
  return {
    text:[...nvidiaText, ...cloudflareText, ...edenaiText, ...minimaxText, ...cliText, ...pollinationsText,
      ...deepseekText, ...opencodeGoText, ...GLM_TEXT_MODELS],
    image:[...cloudflareImage, ...edenai, ...edenaiUniversal, ...pollinations,
      ...comfyui,
      ...IMAGE_MODELS.filter(model => ['minimax', 'puter', 'codex-cli', 'antigravity-cli'].includes(model.provider))],
    transcription:[...cloudflareTranscription, ...edenaiTranscription, ...pollinationsTranscription,
      ...TRANSCRIPTION_MODELS.filter(model => model.provider === 'minimax')],
  };
}
