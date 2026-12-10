import {
  CLOUDFLARE_TEXT_MODELS, IMAGE_MODELS, KIMI_CODE_TEXT_MODELS, KIMI_TEXT_MODELS,
  MINIMAX_TEXT_MODELS, TEXT_MODELS, ZAI_CODING_TEXT_MODELS, ZAI_TEXT_MODELS,
} from '../src/ai-models.js';

const NVIDIA_MODELS_URL = 'https://integrate.api.nvidia.com/v1/models';
const CLOUDFLARE_MODELS_URL = 'https://api.cloudflare.com/client/v4/accounts';
const EDENAI_MODELS_URL = 'https://api.edenai.run/v3/images/models?view=models';
const POLLINATIONS_MODELS_URL = 'https://gen.pollinations.ai/image/models';
const KIMI_MODELS_URL = 'https://api.moonshot.ai/v1/models';
const KIMI_CODE_MODELS_URL = 'https://api.kimi.ai/coding/v1/models';
const MINIMAX_MODELS_URL = 'https://api.minimax.io/v1/models';
const ZAI_MODELS_URL = 'https://api.z.ai/api/paas/v4/models';
const ZAI_CODING_MODELS_URL = 'https://api.z.ai/api/coding/paas/v4/models';
const NON_CHAT_MODEL = /(?:gliner|embed|nemoguard|safety-guard|content-safety|synthetic-video-detector|nvclip|pplx-decider)/i;
const validNvidiaId = value => typeof value === 'string'
  && /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i.test(value);
const validCloudflareId = value => typeof value === 'string'
  && /^@cf\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i.test(value);

function modelName(id) {
  const found = TEXT_MODELS.find(model => model.id === id);
  return found?.name || id;
}

function normalizeNvidiaModels(data) {
  if (!Array.isArray(data)) return [];
  return data.flatMap(model => {
    const id = model?.id;
    if (!validNvidiaId(id) || NON_CHAT_MODEL.test(id)) return [];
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

function normalizePollinationsModels(data) {
  if (!Array.isArray(data)) return [];
  return data.flatMap(model => {
    const id = model?.name;
    if (model?.category !== 'image' || typeof id !== 'string'
        || !/^[a-z0-9][a-z0-9._:/-]{1,200}$/i.test(id)
        || !model.input_modalities?.includes('text') || !model.output_modalities?.includes('image')
        || !model.supported_endpoints?.includes('/image/{prompt}')) return [];
    return [{ id:`pollinations:${id}`, provider:'pollinations', name:model.title || id }];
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

export async function fetchKimiTextModels({ apiKey, request = fetch } = {}) {
  return fetchOpenAIModelList({
    url:KIMI_MODELS_URL, apiKey, provider:'moonshot',
    fallbacks:KIMI_TEXT_MODELS, request,
  });
}

export async function fetchKimiCodeTextModels({ apiKey, request = fetch } = {}) {
  return fetchOpenAIModelList({
    url:KIMI_CODE_MODELS_URL, apiKey, provider:'kimi-code-plan-global',
    fallbacks:KIMI_CODE_TEXT_MODELS, request,
  });
}

export async function fetchMiniMaxTextModels({ apiKey, request = fetch } = {}) {
  return fetchOpenAIModelList({
    url:MINIMAX_MODELS_URL, apiKey, provider:'minimax-coding-plan',
    fallbacks:MINIMAX_TEXT_MODELS, request,
  });
}

export async function fetchZAITextModels({ apiKey, request = fetch } = {}) {
  return fetchOpenAIModelList({
    url:ZAI_MODELS_URL, apiKey, provider:'zai',
    fallbacks:ZAI_TEXT_MODELS, request,
  });
}

export async function fetchZAICodingPlanTextModels({ apiKey, request = fetch } = {}) {
  return fetchOpenAIModelList({
    url:ZAI_CODING_MODELS_URL, apiKey, provider:'zai-coding-plan',
    fallbacks:ZAI_CODING_TEXT_MODELS, request,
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

export async function fetchPollinationsImageModels({ request = fetch } = {}) {
  try {
    const data = await getJson(request, POLLINATIONS_MODELS_URL, { headers:{ accept:'application/json' } });
    const models = normalizePollinationsModels(data);
    return models.length ? models : IMAGE_MODELS.filter(model => model.id.startsWith('pollinations:'));
  } catch {
    return IMAGE_MODELS.filter(model => model.id.startsWith('pollinations:'));
  }
}

export async function fetchAIModelCatalog({
  accountId, cloudflareToken, kimiApiKey, kimiCodeApiKey, minimaxApiKey,
  zaiApiKey, zaiCodingApiKey, request = fetch,
} = {}) {
  const [nvidiaText, cloudflareText, cloudflareImage, edenai, pollinations,
    kimiText, kimiCodeText, minimaxText, zaiText, zaiCodingText] = await Promise.all([
    fetchNvidiaTextModels({ request }),
    fetchCloudflareTextModels({ accountId, apiToken:cloudflareToken, request }),
    fetchCloudflareImageModels({ accountId, apiToken:cloudflareToken, request }),
    fetchEdenAIImageModels({ request }),
    fetchPollinationsImageModels({ request }),
    fetchKimiTextModels({ apiKey:kimiApiKey, request }),
    fetchKimiCodeTextModels({ apiKey:kimiCodeApiKey, request }),
    fetchMiniMaxTextModels({ apiKey:minimaxApiKey, request }),
    fetchZAITextModels({ apiKey:zaiApiKey, request }),
    fetchZAICodingPlanTextModels({ apiKey:zaiCodingApiKey, request }),
  ]);
  return {
    text:[...nvidiaText, ...cloudflareText, ...kimiText, ...kimiCodeText,
      ...minimaxText, ...zaiText, ...zaiCodingText],
    image:[...cloudflareImage, ...edenai, ...pollinations,
      ...IMAGE_MODELS.filter(model => ['minimax', 'zai'].includes(model.provider))],
  };
}
