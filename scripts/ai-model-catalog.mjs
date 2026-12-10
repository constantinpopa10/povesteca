import { IMAGE_MODELS, TEXT_MODELS } from '../src/ai-models.js';

const NVIDIA_MODELS_URL = 'https://integrate.api.nvidia.com/v1/models';
const CLOUDFLARE_MODELS_URL = 'https://api.cloudflare.com/client/v4/accounts';
const NON_CHAT_MODEL = /(?:gliner|embed|nemoguard|safety-guard|content-safety|synthetic-video-detector|nvclip|pplx-decider)/i;
const validNvidiaId = value => typeof value === 'string'
  && /^[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i.test(value);
const validCloudflareId = value => typeof value === 'string'
  && /^@cf\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/i.test(value);

function modelName(id) {
  const found = [...TEXT_MODELS, ...IMAGE_MODELS].find(model => model.id === id);
  return found?.name || id;
}

function normalizeNvidiaModels(data) {
  if (!Array.isArray(data)) return [];
  return data.flatMap(model => {
    const id = model?.id;
    if (!validNvidiaId(id) || NON_CHAT_MODEL.test(id)) return [];
    if (Array.isArray(model.supported_endpoints)
        && !model.supported_endpoints.includes('/v1/chat/completions')) return [];
    return [{ id, name:modelName(id) }];
  }).sort((a, b) => a.name.localeCompare(b.name));
}

function normalizeCloudflareModels(data) {
  if (!Array.isArray(data)) return [];
  return data.flatMap(model => {
    const id = model?.name;
    if (!validCloudflareId(id) || model?.task?.name !== 'Text-to-Image' || model?.deprecated === true) return [];
    const fallback = IMAGE_MODELS.find(item => item.id === id);
    const name = modelName(id) === id ? fallback?.name || id : modelName(id);
    return [{ id, name }];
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
  if (!accountId || !apiToken) return [...IMAGE_MODELS];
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
    return models.length ? models : [...IMAGE_MODELS];
  } catch {
    return [...IMAGE_MODELS];
  }
}

export async function fetchAIModelCatalog({ accountId, cloudflareToken, request = fetch } = {}) {
  const [text, image] = await Promise.all([
    fetchNvidiaTextModels({ request }),
    fetchCloudflareImageModels({ accountId, apiToken:cloudflareToken, request }),
  ]);
  return { text, image };
}
