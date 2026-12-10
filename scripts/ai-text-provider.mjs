const TEXT_ENDPOINTS = Object.freeze({
  nvidia:'https://integrate.api.nvidia.com/v1/chat/completions',
  moonshot:'https://api.moonshot.ai/v1/chat/completions',
  'kimi-code-plan-global':'https://api.kimi.ai/coding/v1/chat/completions',
  'minimax-coding-plan':'https://api.minimax.io/v1/chat/completions',
  zai:'https://api.z.ai/api/paas/v4/chat/completions',
  'zai-coding-plan':'https://api.z.ai/api/coding/paas/v4/chat/completions',
});
export const DEFAULT_TEXT_TIMEOUT_SECONDS = 90;

export async function requestTextCompletion({
  provider, model, apiKey, kimiApiKey, kimiCodeApiKey, minimaxApiKey, zaiApiKey, zaiCodingApiKey,
  cloudflareAccountId, cloudflareApiToken, request = fetch, body,
  timeoutSeconds = DEFAULT_TEXT_TIMEOUT_SECONDS,
}) {
  const resolvedProvider = provider || (model.startsWith('@cf/') ? 'cloudflare' : 'nvidia');
  if (resolvedProvider === 'cloudflare') {
    if (!cloudflareAccountId || !/^[a-f0-9]{32}$/i.test(cloudflareAccountId)
        || !cloudflareApiToken) return { error:'not_configured' };
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${cloudflareAccountId}/ai/v1/chat/completions`;
    const response = await request(endpoint, {
      method:'POST',
      headers:{ 'content-type':'application/json', authorization:`Bearer ${cloudflareApiToken}` },
      signal:AbortSignal.timeout(timeoutSeconds * 1000),
      body:JSON.stringify({ ...body, model }),
    });
    return { response };
  }
  const key = resolvedProvider === 'moonshot' ? kimiApiKey
    : resolvedProvider === 'kimi-code-plan-global' ? kimiCodeApiKey
      : resolvedProvider === 'minimax-coding-plan' ? minimaxApiKey
        : resolvedProvider === 'zai' ? zaiApiKey
          : resolvedProvider === 'zai-coding-plan' ? zaiCodingApiKey : apiKey;
  const endpoint = TEXT_ENDPOINTS[resolvedProvider];
  if (!endpoint) return { error:'invalid_text_provider' };
  if (!key) return { error:'not_configured' };
  const response = await request(endpoint, {
    method:'POST',
    headers:{ 'content-type':'application/json', authorization:`Bearer ${key}` },
    signal:AbortSignal.timeout(timeoutSeconds * 1000),
    body:JSON.stringify({ ...body, model }),
  });
  return { response };
}
