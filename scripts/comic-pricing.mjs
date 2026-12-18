const providers = {
  'codex-cli':'openai', 'antigravity-cli':'google', 'minimax-coding-plan':'minimax',
  deepseek:'deepseek', nvidia:'nvidia',
};

export async function fetchModelPriceMap({ request = fetch } = {}) {
  const response = await request('https://models.dev/api.json', { signal:AbortSignal.timeout(5000) });
  if (!response.ok) throw new Error(`Models.dev returned ${response.status}`);
  return response.json();
}

export function findModelPrice(map, provider, model) {
  if (!Object.hasOwn(providers, provider) || typeof model !== 'string') return null;
  const models = map?.[providers[provider]]?.models;
  const entry = models?.[model] ?? models?.[model.replace(/-(low|medium|high|xhigh|fast|ultrafast)$/, '')];
  if (!entry?.cost) return null;
  const { input = 0, output = 0, cache_read:cacheRead = 0, cache_write:cacheWrite = 0 } = entry.cost;
  return { input, output, cacheRead, cacheWrite, currency:'USD' };
}
